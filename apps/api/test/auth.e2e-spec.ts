import "reflect-metadata";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module.js";
import { AuthRepository } from "../src/auth/auth.repository.js";
import { hashRefreshToken, issueAccessToken } from "../src/auth/auth.tokens.js";
import type { OAuthProvider } from "../src/auth/oauth/oauth-provider.js";
import { OAuthProviderRegistry } from "../src/auth/oauth/oauth-provider.registry.js";
import {
  AuthProvider,
  type OAuthAccount,
  type RefreshSession,
  type User,
  UserRole,
} from "../src/generated/prisma/client.js";
import { PrismaService } from "../src/prisma/prisma.service.js";

// O ConfigModule valida o ambiente no carregamento do AppModule (antes do beforeAll);
// por isso o segredo precisa ser o mesmo definido em vitest.e2e.config.ts.
const SECRET = "test-auth-secret-com-pelo-menos-32-caracteres";
const ACCESS_TTL = 3_600;
const REFRESH_TTL = 7_200;

function makeUser(overrides: Partial<User> = {}): User {
  const now = new Date("2026-12-25T12:00:00.000Z");
  return {
    id: "01940000-0000-7000-8000-000000000001",
    name: "Maria Silva",
    role: UserRole.CUSTOMER,
    avatarUrl: "https://lh3.googleusercontent.com/a/foto",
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
    ...overrides,
  };
}

function makeOAuthAccount(user: User = makeUser()): OAuthAccount {
  const now = new Date("2026-12-25T12:00:00.000Z");
  return {
    id: "01940000-0000-7000-8000-000000000020",
    userId: user.id,
    provider: AuthProvider.GOOGLE,
    providerAccountId: "google-sub-e2e",
    email: "maria@example.com",
    emailVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function expectedUserResponse(user: User = makeUser()) {
  const account = makeOAuthAccount(user);
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    email: account.email,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    address: null,
    providers: [{ provider: AuthProvider.GOOGLE, email: account.email }],
  };
}

function makeSession(overrides: Partial<RefreshSession> = {}): RefreshSession {
  const now = new Date();
  return {
    id: "01940000-0000-7000-8000-000000000010",
    userId: makeUser().id,
    tokenHash: "hash-atual",
    previousTokenHash: null,
    expiresAt: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
    revokedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function getSetCookies(headers: Record<string, unknown>): string[] {
  const raw = headers["set-cookie"];
  if (Array.isArray(raw)) {
    return raw.map(String);
  }
  return typeof raw === "string" ? [raw] : [];
}

function findCookie(cookies: string[], name: string): string | undefined {
  const prefix = `${name}=`;
  return cookies.find((cookie) => cookie.startsWith(prefix));
}

function cookieValue(cookies: string[], name: string): string | undefined {
  const line = findCookie(cookies, name);
  if (!line) {
    return undefined;
  }
  const prefix = `${name}=`;
  return decodeURIComponent(line.slice(prefix.length).split(";")[0] ?? "");
}

describe("Auth (e2e HTTP com provedor e repositório mockados)", () => {
  let app: INestApplication;

  const prismaMock = {
    $connect: vi.fn().mockResolvedValue(undefined),
    $disconnect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue(undefined),
  };

  const providerMock: OAuthProvider = {
    provider: AuthProvider.GOOGLE,
    createAuthorizationRequest: vi.fn(),
    exchangeCode: vi.fn(),
  };

  const registryMock = {
    get: vi.fn((provider: AuthProvider) =>
      provider === AuthProvider.GOOGLE ? providerMock : undefined,
    ),
  };

  const repoMock = {
    findOAuthAccountByProviderAccount: vi.fn(),
    findOAuthAccountByEmail: vi.fn(),
    findUserById: vi.fn(),
    createUserWithOAuthAccount: vi.fn(),
    updateUser: vi.fn(),
    updateOAuthAccountEmail: vi.fn(),
    updateUserProfile: vi.fn(),
    createRefreshSession: vi.fn(),
    findRefreshSessionByTokenHash: vi.fn(),
    findRefreshSessionByPreviousTokenHash: vi.fn(),
    findRefreshSessionByTokenOrPreviousHash: vi.fn(),
    rotateRefreshSession: vi.fn(),
    revokeRefreshSessionById: vi.fn(),
  };

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_DOCS = "false";
    process.env.ENABLE_METRICS_ENDPOINT = "false";
    process.env.CORS_ORIGINS = "http://localhost:3000";
    process.env.WEB_APP_URL = "http://localhost:3000";
    process.env.PUBLIC_API_URL = "http://localhost:3001";
    process.env.AUTH_SECRET = SECRET;
    process.env.AUTH_ACCESS_TTL_SECONDS = String(ACCESS_TTL);
    process.env.AUTH_REFRESH_TTL_SECONDS = String(REFRESH_TTL);
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(AuthRepository)
      .useValue(repoMock)
      .overrideProvider(OAuthProviderRegistry)
      .useValue(registryMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(helmet({ contentSecurityPolicy: false }));
    app.use(cookieParser());
    app.enableCors({ origin: ["http://localhost:3000"], credentials: true });
    app.setGlobalPrefix("api", { exclude: ["health/{*path}", "metrics"] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(providerMock.createAuthorizationRequest).mockResolvedValue({
      url: new URL("https://accounts.google.com/o/oauth2/v2/auth?state=state-e2e"),
      state: "state-e2e",
      nonce: "nonce-e2e",
      codeVerifier: "verifier-e2e",
    });
    vi.mocked(providerMock.exchangeCode).mockResolvedValue({
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-e2e",
      email: "Maria@Example.com",
      emailVerified: true,
      name: "Maria Silva",
      avatarUrl: "https://lh3.googleusercontent.com/a/foto",
    });
    registryMock.get.mockImplementation((provider: AuthProvider) =>
      provider === AuthProvider.GOOGLE ? providerMock : undefined,
    );
    repoMock.findOAuthAccountByProviderAccount.mockResolvedValue(null);
    repoMock.findOAuthAccountByEmail.mockResolvedValue(null);
    repoMock.findUserById.mockResolvedValue({
      ...makeUser(),
      oauthAccounts: [makeOAuthAccount()],
    });
    repoMock.createUserWithOAuthAccount.mockResolvedValue(makeUser());
    repoMock.updateUser.mockResolvedValue(makeUser());
    repoMock.updateOAuthAccountEmail.mockResolvedValue(undefined);
    repoMock.updateUserProfile.mockResolvedValue(makeUser());
    repoMock.createRefreshSession.mockResolvedValue(makeSession());
    repoMock.findRefreshSessionByTokenHash.mockResolvedValue(null);
    repoMock.findRefreshSessionByPreviousTokenHash.mockResolvedValue(null);
    repoMock.findRefreshSessionByTokenOrPreviousHash.mockResolvedValue(null);
    repoMock.rotateRefreshSession.mockResolvedValue(true);
    repoMock.revokeRefreshSessionById.mockResolvedValue(undefined);
  });

  it("inicia o login com cookie de transação e redireciona para o Google", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/auth/google")
      .query({ returnTo: "/carrinho?item=1" })
      .expect(302);

    expect(res.headers.location).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth?state=state-e2e",
    );
    const cookies = getSetCookies(res.headers);
    const transactionCookie = findCookie(cookies, "dea_oauth_tx");
    expect(transactionCookie).toBeDefined();
    expect(transactionCookie).toMatch(/HttpOnly/i);
    expect(transactionCookie).toMatch(/SameSite=Lax/i);
    expect(transactionCookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(transactionCookie).toMatch(/Max-Age=600/);
    expect(transactionCookie).not.toMatch(/Domain=/i);
  });

  it("retorna google_indisponivel na URL de erro quando o provedor não está configurado", async () => {
    registryMock.get.mockReturnValueOnce(undefined);

    const res = await request(app.getHttpServer()).get("/api/v1/auth/google").expect(302);

    expect(res.headers.location).toBe("http://localhost:3000/login?erro=google_indisponivel");
  });

  it("callback cria sessão, define cookies HttpOnly e redireciona para o returnTo interno", async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.get("/api/v1/auth/google").query({ returnTo: "/produtos/camiseta" }).expect(302);

    const res = await agent
      .get("/api/v1/auth/google/callback")
      .query({ code: "code-e2e", state: "state-e2e" })
      .expect(302);

    expect(res.headers.location).toBe("http://localhost:3000/produtos/camiseta");
    const cookies = getSetCookies(res.headers);
    const accessCookie = findCookie(cookies, "dea_access");
    const refreshCookie = findCookie(cookies, "dea_refresh");
    const transactionCookie = findCookie(cookies, "dea_oauth_tx");

    expect(accessCookie).toMatch(/HttpOnly/i);
    expect(accessCookie).toMatch(/SameSite=Lax/i);
    expect(accessCookie).toMatch(/Path=\/(;|$)/);
    expect(accessCookie).toMatch(new RegExp(`Max-Age=${ACCESS_TTL}`));
    expect(accessCookie).not.toMatch(/Domain=/i);

    expect(refreshCookie).toMatch(/HttpOnly/i);
    expect(refreshCookie).toMatch(/SameSite=Lax/i);
    expect(refreshCookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(refreshCookie).toMatch(new RegExp(`Max-Age=${REFRESH_TTL}`));
    expect(refreshCookie).not.toMatch(/Domain=/i);

    expect(transactionCookie).toMatch(/dea_oauth_tx=;/);

    const accessToken = cookieValue(cookies, "dea_access");
    const refreshToken = cookieValue(cookies, "dea_refresh");
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
    expect(res.text).not.toContain(accessToken ?? "");
    expect(res.text).not.toContain(refreshToken ?? "");
    expect(repoMock.createRefreshSession).toHaveBeenCalledWith(
      expect.objectContaining({ tokenHash: hashRefreshToken(refreshToken ?? "") }),
    );

    const meRes = await agent.get("/api/v1/auth/me").expect(200);
    expect(meRes.body).toEqual(expectedUserResponse());
  });

  it("callback redireciona para /login?erro=... em falhas de fluxo", async () => {
    const cancelled = await request(app.getHttpServer())
      .get("/api/v1/auth/google/callback")
      .query({ error: "access_denied" })
      .expect(302);
    expect(cancelled.headers.location).toBe("http://localhost:3000/login?erro=login_cancelado");

    const invalidStateAgent = request.agent(app.getHttpServer());
    await invalidStateAgent.get("/api/v1/auth/google").expect(302);
    const invalidState = await invalidStateAgent
      .get("/api/v1/auth/google/callback")
      .query({ code: "code-e2e", state: "state-errado" })
      .expect(302);
    expect(invalidState.headers.location).toBe("http://localhost:3000/login?erro=sessao_invalida");

    vi.mocked(providerMock.exchangeCode).mockResolvedValueOnce({
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-e2e",
      email: "maria@example.com",
      emailVerified: false,
      name: "Maria Silva",
      avatarUrl: null,
    });
    const unverifiedAgent = request.agent(app.getHttpServer());
    await unverifiedAgent.get("/api/v1/auth/google").expect(302);
    const unverified = await unverifiedAgent
      .get("/api/v1/auth/google/callback")
      .query({ code: "code-e2e", state: "state-e2e" })
      .expect(302);
    expect(unverified.headers.location).toBe(
      "http://localhost:3000/login?erro=email_nao_verificado",
    );

    vi.mocked(providerMock.exchangeCode).mockRejectedValueOnce(new Error("falha externa"));
    const unexpectedAgent = request.agent(app.getHttpServer());
    await unexpectedAgent.get("/api/v1/auth/google").expect(302);
    const unexpected = await unexpectedAgent
      .get("/api/v1/auth/google/callback")
      .query({ code: "code-e2e", state: "state-e2e" })
      .expect(302);
    expect(unexpected.headers.location).toBe("http://localhost:3000/login?erro=erro_inesperado");
  });

  it("bloqueia returnTo externo no callback e redireciona para a home", async () => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .get("/api/v1/auth/google")
      .query({ returnTo: "https://exemplo.com/phishing" })
      .expect(302);

    const res = await agent
      .get("/api/v1/auth/google/callback")
      .query({ code: "code-e2e", state: "state-e2e" })
      .expect(302);

    expect(res.headers.location).toBe("http://localhost:3000/");
  });

  it("GET /me retorna 200 com access token válido e 401 RFC 9457 sem token ou expirado", async () => {
    const user = makeUser();
    const validToken = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
    });

    const ok = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Cookie", `dea_access=${validToken}`)
      .expect(200);
    expect(ok.body).toEqual(expectedUserResponse(user));
    expect(ok.body).not.toHaveProperty("accessToken");
    expect(ok.body).not.toHaveProperty("refreshToken");

    const missing = await request(app.getHttpServer()).get("/api/v1/auth/me").expect(401);
    expect(missing.headers["content-type"]).toContain("application/problem+json");
    expect(missing.body).toMatchObject({
      type: "about:blank",
      status: 401,
      instance: "/api/v1/auth/me",
    });

    const expiredToken = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: 10,
      now: new Date(Date.now() - 60_000),
    });
    const expired = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Cookie", `dea_access=${expiredToken}`)
      .expect(401);
    expect(expired.headers["content-type"]).toContain("application/problem+json");
  });

  it("PATCH /me atualiza nome, telefone e endereço e retorna o perfil atualizado", async () => {
    const user = makeUser();
    const validToken = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
    });
    const updatedUser = makeUser({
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
    repoMock.updateUserProfile.mockResolvedValueOnce(updatedUser);

    const res = await request(app.getHttpServer())
      .patch("/api/v1/auth/me")
      .set("Cookie", `dea_access=${validToken}`)
      .send({
        name: "Maria Souza",
        phone: "(11) 91234-5678",
        address: {
          postalCode: "01001-000",
          street: "Praça da Sé",
          number: "100",
          complement: "",
          neighborhood: "Sé",
          city: "São Paulo",
          state: "SP",
        },
      })
      .expect(200);

    expect(repoMock.updateUserProfile).toHaveBeenCalledWith(user.id, {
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
    expect(res.body).toEqual({
      id: updatedUser.id,
      name: "Maria Souza",
      role: updatedUser.role,
      email: makeOAuthAccount(updatedUser).email,
      avatarUrl: updatedUser.avatarUrl,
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
      providers: [{ provider: AuthProvider.GOOGLE, email: makeOAuthAccount(updatedUser).email }],
    });
  });

  it("PATCH /me aceita limpar telefone e endereço", async () => {
    const user = makeUser();
    const validToken = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
    });

    await request(app.getHttpServer())
      .patch("/api/v1/auth/me")
      .set("Cookie", `dea_access=${validToken}`)
      .send({ name: user.name, phone: null, address: null })
      .expect(200);

    expect(repoMock.updateUserProfile).toHaveBeenCalledWith(user.id, {
      name: user.name,
      phone: null,
      address: null,
    });
  });

  it("PATCH /me valida payload e exige sessão válida", async () => {
    const user = makeUser();
    const validToken = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
    });

    const invalidPhone = await request(app.getHttpServer())
      .patch("/api/v1/auth/me")
      .set("Cookie", `dea_access=${validToken}`)
      .send({ name: user.name, phone: "123", address: null })
      .expect(400);
    expect(invalidPhone.headers["content-type"]).toContain("application/problem+json");

    const invalidState = await request(app.getHttpServer())
      .patch("/api/v1/auth/me")
      .set("Cookie", `dea_access=${validToken}`)
      .send({
        name: user.name,
        phone: null,
        address: {
          postalCode: "01001000",
          street: "Praça da Sé",
          number: "100",
          complement: null,
          neighborhood: "Sé",
          city: "São Paulo",
          state: "XX",
        },
      })
      .expect(400);
    expect(invalidState.headers["content-type"]).toContain("application/problem+json");

    const unknownField = await request(app.getHttpServer())
      .patch("/api/v1/auth/me")
      .set("Cookie", `dea_access=${validToken}`)
      .send({ name: user.name, phone: null, address: null, email: "outro@example.com" })
      .expect(400);
    expect(unknownField.headers["content-type"]).toContain("application/problem+json");

    const unauthorized = await request(app.getHttpServer())
      .patch("/api/v1/auth/me")
      .send({ name: user.name, phone: null, address: null })
      .expect(401);
    expect(unauthorized.headers["content-type"]).toContain("application/problem+json");
    expect(repoMock.updateUserProfile).not.toHaveBeenCalled();
  });

  it("POST /refresh rotaciona a sessão retornando 204 e cookies renovados", async () => {
    const session = makeSession();
    repoMock.findRefreshSessionByTokenHash.mockResolvedValueOnce({
      ...session,
      user: makeUser(),
    });
    const currentToken = "refresh-token-e2e";

    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", `dea_refresh=${currentToken}`)
      .expect(204);

    expect(res.text).toBe("");
    const cookies = getSetCookies(res.headers);
    expect(findCookie(cookies, "dea_access")).toMatch(/HttpOnly/i);
    const newRefreshCookie = findCookie(cookies, "dea_refresh");
    expect(newRefreshCookie).toMatch(/HttpOnly/i);
    expect(newRefreshCookie).toMatch(/Path=\/api\/v1\/auth/);
    const newRefreshToken = cookieValue(cookies, "dea_refresh");
    expect(newRefreshToken).toBeTruthy();
    expect(newRefreshToken).not.toBe(currentToken);
    expect(repoMock.rotateRefreshSession).toHaveBeenCalledWith({
      sessionId: session.id,
      currentTokenHash: hashRefreshToken(currentToken),
      nextTokenHash: hashRefreshToken(newRefreshToken ?? ""),
      now: expect.any(Date),
    });
  });

  it("POST /refresh em falha retorna 401 RFC 9457 e limpa os cookies", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", "dea_refresh=token-invalido")
      .expect(401);

    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({ status: 401 });
    const cookies = getSetCookies(res.headers);
    expect(findCookie(cookies, "dea_access")).toMatch(/dea_access=;/);
    expect(findCookie(cookies, "dea_refresh")).toMatch(/dea_refresh=;/);
    expect(findCookie(cookies, "dea_refresh")).toMatch(/Path=\/api\/v1\/auth/);
  });

  it("POST /logout revoga a sessão, retorna 204 e limpa os cookies", async () => {
    const session = makeSession();
    repoMock.findRefreshSessionByTokenOrPreviousHash.mockResolvedValueOnce(session);

    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/logout")
      .set("Cookie", "dea_refresh=refresh-token-e2e")
      .expect(204);

    expect(res.text).toBe("");
    expect(repoMock.findRefreshSessionByTokenOrPreviousHash).toHaveBeenCalledWith(
      hashRefreshToken("refresh-token-e2e"),
    );
    expect(repoMock.revokeRefreshSessionById).toHaveBeenCalledWith(session.id, expect.any(Date));
    const cookies = getSetCookies(res.headers);
    expect(findCookie(cookies, "dea_access")).toMatch(/dea_access=;/);
    expect(findCookie(cookies, "dea_refresh")).toMatch(/dea_refresh=;/);
    expect(findCookie(cookies, "dea_oauth_tx")).toMatch(/dea_oauth_tx=;/);
  });

  it("CORS permite credenciais apenas para a origem configurada", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Origin", "http://localhost:3000")
      .expect(401);

    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });
});
