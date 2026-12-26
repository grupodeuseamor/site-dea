import "reflect-metadata";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module.js";
import { issueAccessToken } from "../src/auth/auth.tokens.js";
import { setupOpenApi } from "../src/common/openapi/setup-openapi.js";
import { UserRole } from "../src/generated/prisma/client.js";
import { PrismaService } from "../src/prisma/prisma.service.js";

const SECRET = "test-auth-secret-com-pelo-menos-32-caracteres";
const ADMIN_USER_ID = "01940000-0000-7000-8000-000000000099";

function makeAuthUser(role: UserRole) {
  const now = new Date("2026-12-25T12:00:00.000Z");
  return {
    id: ADMIN_USER_ID,
    name: "Admin E2E",
    role,
    avatarUrl: null,
    phone: null,
    addressPostalCode: null,
    addressStreet: null,
    addressNumber: null,
    addressComplement: null,
    addressNeighborhood: null,
    addressCity: null,
    addressState: null,
    createdAt: now,
    updatedAt: now,
    oauthAccounts: [],
  };
}

async function accessCookie(): Promise<string> {
  const token = await issueAccessToken({
    userId: ADMIN_USER_ID,
    sessionId: "01940000-0000-7000-8000-0000000000aa",
    secret: SECRET,
    ttlSeconds: 3600,
  });
  return `dea_access=${token}`;
}

describe("DEA API (e2e)", () => {
  let app: INestApplication;

  const prismaMock = {
    $connect: vi.fn().mockResolvedValue(undefined),
    $disconnect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue(undefined),
    user: {
      findUnique: vi.fn(),
    },
  };

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_DOCS = "true";
    process.env.ENABLE_METRICS_ENDPOINT = "false";
    process.env.CORS_ORIGINS = "http://localhost:3000";

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(helmet({ contentSecurityPolicy: false }));
    app.use(cookieParser());
    app.setGlobalPrefix("api", { exclude: ["health/{*path}", "metrics"] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    setupOpenApi(app, { enabled: true, version: "0.1.0" });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("GET /health/live retorna 200 ok", async () => {
    const res = await request(app.getHttpServer()).get("/health/live").expect(200);
    expect(res.body).toMatchObject({ status: "ok" });
  });

  it("GET /health/ready retorna 200 ok com banco saudável", async () => {
    const res = await request(app.getHttpServer()).get("/health/ready").expect(200);
    expect(res.body).toMatchObject({
      status: "ok",
      details: { database: { status: "up" } },
    });
  });

  it("GET /api/v1 retorna Hello World com headers de segurança e requestId", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1")
      .set("x-request-id", "test-req-123")
      .expect(200);

    expect(res.body).toEqual({ message: "Hello World" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-request-id"]).toBe("test-req-123");
  });

  it("rejeita POST /api/v1/admin/products sem sessão (401)", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/admin/products")
      .send({ name: "Produto sem tamanho", description: "Desc", priceCents: 1000, sizes: [] })
      .expect(401);

    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 401 });
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejeita POST /api/v1/admin/products de usuário CUSTOMER (403)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeAuthUser(UserRole.CUSTOMER));

    const res = await request(app.getHttpServer())
      .post("/api/v1/admin/products")
      .set("Cookie", await accessCookie())
      .send({ name: "Produto sem tamanho", description: "Desc", priceCents: 1000, sizes: [] })
      .expect(403);

    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 403 });
  });

  it("rejeita payload inválido em POST /api/v1/admin/products (RFC 9457)", async () => {
    prismaMock.user.findUnique.mockResolvedValue(makeAuthUser(UserRole.ADMIN));

    const res = await request(app.getHttpServer())
      .post("/api/v1/admin/products")
      .set("Cookie", await accessCookie())
      .send({ name: "Produto sem tamanho", description: "Desc", priceCents: 1000, sizes: [] })
      .expect(400);

    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 400 });
  });

  it("retorna 404 no formato RFC 9457 (Problem Details)", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/rota-inexistente").expect(404);

    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({
      type: "about:blank",
      status: 404,
      instance: "/api/v1/rota-inexistente",
    });
    expect(typeof res.body.requestId).toBe("string");
  });

  it("GET /docs-json publica especificação OpenAPI com rotas de catálogo", async () => {
    const res = await request(app.getHttpServer()).get("/docs-json").expect(200);
    expect(res.body.info).toMatchObject({ title: "DEA API" });
    expect(res.body.paths).toHaveProperty("/api/v1/products");
    expect(res.body.paths).toHaveProperty("/api/v1/tags");
    expect(res.body.paths).toHaveProperty("/api/v1/store-settings");
    expect(res.body.paths).toHaveProperty("/api/v1/admin/products");
    expect(res.body.paths).toHaveProperty("/api/v1/admin/tags");
    expect(res.body.paths).toHaveProperty("/api/v1/admin/store-settings");
    expect(res.body.paths).toHaveProperty("/api/v1/admin/uploads/images");
    expect(res.body.paths).toHaveProperty("/api/v1/media/{folder}/{filename}");
    expect(res.body.paths).toHaveProperty("/api/v1/auth/google");
    expect(res.body.paths).toHaveProperty("/api/v1/auth/google/callback");
    expect(res.body.paths).toHaveProperty("/api/v1/auth/me");
    expect(res.body.paths).toHaveProperty("/api/v1/auth/refresh");
    expect(res.body.paths).toHaveProperty("/api/v1/auth/logout");
  });

  it("GET /api/v1/media rejeita nome de arquivo inválido (RFC 9457)", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/media/products/arquivo-invalido.png")
      .expect(400);

    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 400 });
  });

  it("GET /metrics retorna 404 RFC 9457 quando desabilitado", async () => {
    const res = await request(app.getHttpServer()).get("/metrics").expect(404);
    expect(res.headers["content-type"]).toContain("application/problem+json");
  });
});
