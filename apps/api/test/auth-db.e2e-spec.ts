import "reflect-metadata";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { AuthRepository } from "../src/auth/auth.repository.js";
import { hashRefreshToken, issueAccessToken } from "../src/auth/auth.tokens.js";
import { AuthProvider, UserRole } from "../src/generated/prisma/client.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { resetTestDatabase } from "./helpers/test-db.js";

const runDbE2e = process.env.RUN_DB_E2E === "true";
const SECRET = "test-auth-secret-com-pelo-menos-32-caracteres";

describe.skipIf(!runDbE2e)("Auth (e2e com PostgreSQL real)", () => {
  let app: INestApplication;
  let repository: AuthRepository;
  let prisma: PrismaService;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_DOCS = "false";
    process.env.ENABLE_METRICS_ENDPOINT = "false";
    process.env.CORS_ORIGINS = "http://localhost:3000";

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api", { exclude: ["health/{*path}", "metrics"] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    await app.init();

    prisma = app.get(PrismaService);
    repository = app.get(AuthRepository);
  });

  afterAll(async () => {
    if (app) {
      await resetTestDatabase(prisma);
      await app.close();
    }
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  it("cria usuário e conta OAuth na mesma operação e impede duplicidade", async () => {
    const created = await repository.createUserWithOAuthAccount({
      name: "Maria Silva",
      email: "maria@example.com",
      emailVerifiedAt: new Date(),
      avatarUrl: null,
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-1",
    });

    expect(created).not.toHaveProperty("email");
    expect(created.role).toBe("CUSTOMER");
    const account = await repository.findOAuthAccountByProviderAccount(
      AuthProvider.GOOGLE,
      "google-sub-1",
    );
    expect(account?.userId).toBe(created.id);
    expect(account?.email).toBe("maria@example.com");
    expect(account?.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(repository.findOAuthAccountByEmail("maria@example.com")).resolves.toMatchObject({
      id: account?.id,
      userId: created.id,
    });

    await expect(
      repository.createUserWithOAuthAccount({
        name: "Outra Maria",
        email: "outra@example.com",
        emailVerifiedAt: new Date(),
        avatarUrl: null,
        provider: AuthProvider.GOOGLE,
        providerAccountId: "google-sub-1",
      }),
    ).rejects.toThrow();

    await expect(
      repository.createUserWithOAuthAccount({
        name: "Outra Pessoa",
        email: "maria@example.com",
        emailVerifiedAt: new Date(),
        avatarUrl: null,
        provider: AuthProvider.GOOGLE,
        providerAccountId: "google-sub-2",
      }),
    ).rejects.toThrow();
  });

  it("persiste o perfil (telefone e endereço) e o e-mail do provedor", async () => {
    const user = await repository.createUserWithOAuthAccount({
      name: "Maria Silva",
      email: "maria@example.com",
      emailVerifiedAt: new Date(),
      avatarUrl: null,
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-profile",
    });

    const updated = await repository.updateUserProfile(user.id, {
      name: "Maria Souza",
      phone: "11912345678",
      address: {
        postalCode: "01001000",
        street: "Praça da Sé",
        number: "100",
        complement: null,
        neighborhood: "Sé",
        city: "São Paulo",
        state: "SP",
      },
    });

    expect(updated).toMatchObject({
      name: "Maria Souza",
      phone: "11912345678",
      addressPostalCode: "01001000",
      addressStreet: "Praça da Sé",
      addressNumber: "100",
      addressComplement: null,
      addressNeighborhood: "Sé",
      addressCity: "São Paulo",
      addressState: "SP",
    });

    const account = await repository.findOAuthAccountByProviderAccount(
      AuthProvider.GOOGLE,
      "google-sub-profile",
    );
    expect(account?.email).toBe("maria@example.com");

    const verifiedAt = new Date("2026-12-26T12:00:00.000Z");
    await repository.updateOAuthAccountEmail(
      account?.id ?? "",
      "maria.nova@example.com",
      verifiedAt,
    );
    const updatedAccount = await repository.findOAuthAccountByProviderAccount(
      AuthProvider.GOOGLE,
      "google-sub-profile",
    );
    expect(updatedAccount?.email).toBe("maria.nova@example.com");
    expect(updatedAccount?.emailVerifiedAt).toEqual(verifiedAt);

    const cleared = await repository.updateUserProfile(user.id, {
      name: "Maria Souza",
      phone: null,
      address: null,
    });
    expect(cleared.phone).toBeNull();
    expect(cleared.addressPostalCode).toBeNull();
    expect(cleared.addressState).toBeNull();
  });

  it("rotaciona o refresh token, detecta reutilização do anterior e revoga a sessão", async () => {
    const user = await repository.createUserWithOAuthAccount({
      name: "Maria Silva",
      email: "maria@example.com",
      emailVerifiedAt: new Date(),
      avatarUrl: null,
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-1",
    });

    const firstToken = "refresh-token-1";
    const secondToken = "refresh-token-2";
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const session = await repository.createRefreshSession({
      userId: user.id,
      tokenHash: hashRefreshToken(firstToken),
      expiresAt,
    });

    const rotated = await repository.rotateRefreshSession({
      sessionId: session.id,
      currentTokenHash: hashRefreshToken(firstToken),
      nextTokenHash: hashRefreshToken(secondToken),
      now,
    });
    expect(rotated).toBe(true);

    const byNewToken = await repository.findRefreshSessionByTokenHash(
      hashRefreshToken(secondToken),
    );
    expect(byNewToken?.id).toBe(session.id);
    expect(byNewToken?.expiresAt).toEqual(expiresAt);
    expect(byNewToken?.user.name).toBe("Maria Silva");

    const reusedPrevious = await repository.findRefreshSessionByPreviousTokenHash(
      hashRefreshToken(firstToken),
    );
    expect(reusedPrevious?.id).toBe(session.id);

    await repository.revokeRefreshSessionById(session.id, new Date());
    const revoked = await repository.findRefreshSessionByTokenHash(hashRefreshToken(secondToken));
    expect(revoked?.revokedAt).not.toBeNull();
  });

  it("protege /admin, retorna 403 para CUSTOMER e reflete promoção para ADMIN imediatamente", async () => {
    const user = await repository.createUserWithOAuthAccount({
      name: "Maria Silva",
      email: "maria@example.com",
      emailVerifiedAt: new Date(),
      avatarUrl: null,
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-admin-guard",
    });
    const token = await issueAccessToken({
      userId: user.id,
      sessionId: "01940000-0000-7000-8000-0000000000bb",
      secret: SECRET,
      ttlSeconds: 3600,
    });
    const cookie = `dea_access=${token}`;

    const forbidden = await request(app.getHttpServer())
      .get("/api/v1/admin/tags")
      .set("Cookie", cookie)
      .expect(403);
    expect(forbidden.headers["content-type"]).toContain("application/problem+json");
    expect(forbidden.body).toMatchObject({ status: 403 });

    await prisma.user.update({
      where: { id: user.id },
      data: { role: UserRole.ADMIN },
    });

    const allowed = await request(app.getHttpServer())
      .get("/api/v1/admin/tags")
      .set("Cookie", cookie)
      .expect(200);
    expect(allowed.body).toMatchObject({ items: [], meta: { total: 0 } });

    await prisma.user.update({
      where: { id: user.id },
      data: { role: UserRole.CUSTOMER },
    });

    await request(app.getHttpServer()).get("/api/v1/admin/tags").set("Cookie", cookie).expect(403);

    await request(app.getHttpServer()).get("/api/v1/tags").expect(200);
  });
});
