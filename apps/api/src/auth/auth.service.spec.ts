import { UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../config/env.schema.js";
import {
  AuthProvider,
  Prisma,
  type OAuthAccount,
  type RefreshSession,
  type User,
  UserRole,
} from "../generated/prisma/client.js";
import { AuthFlowError } from "./auth.errors.js";
import type { AuthRepository } from "./auth.repository.js";
import { sanitizeReturnTo } from "./auth.return-to.js";
import { AuthService } from "./auth.service.js";
import { hashRefreshToken, issueAccessToken, verifyAccessToken } from "./auth.tokens.js";
import type { OAuthProvider, OAuthUserProfile } from "./oauth/oauth-provider.js";
import type { OAuthProviderRegistry } from "./oauth/oauth-provider.registry.js";
import { encryptOAuthTransaction } from "./oauth/oauth-transaction.js";

const SECRET = "a".repeat(48);
const NOW = new Date("2026-12-25T12:00:00.000Z");
const WEB_APP_URL = "http://localhost:3000";
const PUBLIC_API_URL = "http://localhost:3001";
const ACCESS_TTL = 86_400;
const REFRESH_TTL = 604_800;

function makeUser(overrides: Partial<User> = {}): User {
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
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeSession(overrides: Partial<RefreshSession> = {}): RefreshSession {
  return {
    id: "01940000-0000-7000-8000-000000000010",
    userId: makeUser().id,
    tokenHash: "hash-atual",
    previousTokenHash: null,
    expiresAt: new Date(NOW.getTime() + REFRESH_TTL * 1000),
    revokedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeOAuthAccount(
  user: User,
  overrides: Partial<OAuthAccount> = {},
): OAuthAccount & { user: User } {
  return {
    id: "01940000-0000-7000-8000-000000000020",
    userId: user.id,
    provider: AuthProvider.GOOGLE,
    providerAccountId: "google-sub-123",
    email: "maria@example.com",
    emailVerifiedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    user,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<OAuthUserProfile> = {}): OAuthUserProfile {
  return {
    provider: AuthProvider.GOOGLE,
    providerAccountId: "google-sub-123",
    email: "Maria@Example.com",
    emailVerified: true,
    name: "Maria Silva",
    avatarUrl: "https://lh3.googleusercontent.com/a/foto",
    ...overrides,
  };
}

function createConfig(overrides: Record<string, unknown> = {}): ConfigService<Env, true> {
  const values: Record<string, unknown> = {
    WEB_APP_URL,
    PUBLIC_API_URL,
    AUTH_SECRET: SECRET,
    AUTH_ACCESS_TTL_SECONDS: ACCESS_TTL,
    AUTH_REFRESH_TTL_SECONDS: REFRESH_TTL,
    ...overrides,
  };
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService<Env, true>;
}

function createRepoMock(): AuthRepository {
  return {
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
  } as unknown as AuthRepository;
}

function createProviderMock(): OAuthProvider {
  return {
    provider: AuthProvider.GOOGLE,
    createAuthorizationRequest: vi.fn(),
    exchangeCode: vi.fn(),
  };
}

function createRegistryMock(provider: OAuthProvider = createProviderMock()): OAuthProviderRegistry {
  return {
    get: vi.fn((requested: AuthProvider) =>
      requested === provider.provider ? provider : undefined,
    ),
  } as unknown as OAuthProviderRegistry;
}

function createService(
  options: {
    repo?: AuthRepository;
    provider?: OAuthProvider;
    registry?: OAuthProviderRegistry;
    config?: ConfigService<Env, true>;
  } = {},
) {
  const repo = options.repo ?? createRepoMock();
  const provider = options.provider ?? createProviderMock();
  const registry = options.registry ?? createRegistryMock(provider);
  const config = options.config ?? createConfig();
  const service = new AuthService(repo, registry, config);
  return { service, repo, provider, registry };
}

async function makeTransaction(
  overrides: {
    provider?: AuthProvider;
    state?: string;
    nonce?: string;
    codeVerifier?: string;
    returnTo?: string;
  } = {},
): Promise<string> {
  return encryptOAuthTransaction(
    {
      provider: overrides.provider ?? AuthProvider.GOOGLE,
      state: overrides.state ?? "state-1",
      nonce: overrides.nonce ?? "nonce-1",
      codeVerifier: overrides.codeVerifier ?? "verifier-1",
      returnTo: overrides.returnTo ?? "/produtos",
    },
    SECRET,
  );
}

const CALLBACK_URL = "/api/v1/auth/google/callback?code=code-123&state=state-1";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("sanitizeReturnTo", () => {
  it("aceita caminhos internos e cai na home para destinos externos ou inválidos", () => {
    expect(sanitizeReturnTo("/produtos", WEB_APP_URL)).toBe("/produtos");
    expect(sanitizeReturnTo("/carrinho?item=1#topo", WEB_APP_URL)).toBe("/carrinho?item=1#topo");
    expect(sanitizeReturnTo("https://exemplo.com", WEB_APP_URL)).toBe("/");
    expect(sanitizeReturnTo("//exemplo.com", WEB_APP_URL)).toBe("/");
    expect(sanitizeReturnTo("/\\exemplo.com", WEB_APP_URL)).toBe("/");
    expect(sanitizeReturnTo(undefined, WEB_APP_URL)).toBe("/");
    expect(sanitizeReturnTo("", WEB_APP_URL)).toBe("/");
    expect(sanitizeReturnTo(123, WEB_APP_URL)).toBe("/");
  });
});

describe("AuthService.startLogin", () => {
  it("cria transação criptografada e redireciona para o Google", async () => {
    const { service, provider } = createService();
    vi.mocked(provider.createAuthorizationRequest).mockResolvedValue({
      url: new URL("https://accounts.google.com/o/oauth2/v2/auth?state=state-1"),
      state: "state-1",
      nonce: "nonce-1",
      codeVerifier: "verifier-1",
    });

    const result = await service.startLogin(AuthProvider.GOOGLE, "/carrinho");

    expect(result.authorizationUrl).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth?state=state-1",
    );
    expect(result.transactionToken.length).toBeGreaterThan(20);
    expect(provider.createAuthorizationRequest).toHaveBeenCalledTimes(1);

    const { decryptOAuthTransaction } = await import("./oauth/oauth-transaction.js");
    const transaction = await decryptOAuthTransaction(result.transactionToken, SECRET);
    expect(transaction).toEqual({
      provider: AuthProvider.GOOGLE,
      state: "state-1",
      nonce: "nonce-1",
      codeVerifier: "verifier-1",
      returnTo: "/carrinho",
    });
  });

  it("bloqueia returnTo externo usando a home como retorno", async () => {
    const { service, provider } = createService();
    vi.mocked(provider.createAuthorizationRequest).mockResolvedValue({
      url: new URL("https://accounts.google.com/o/oauth2/v2/auth?state=state-1"),
      state: "state-1",
      nonce: "nonce-1",
      codeVerifier: "verifier-1",
    });

    const result = await service.startLogin(AuthProvider.GOOGLE, "https://exemplo.com/phishing");

    const { decryptOAuthTransaction } = await import("./oauth/oauth-transaction.js");
    const transaction = await decryptOAuthTransaction(result.transactionToken, SECRET);
    expect(transaction?.returnTo).toBe("/");
  });

  it("retorna google_indisponivel quando o provider não está configurado", async () => {
    const registry = { get: vi.fn(() => undefined) } as unknown as OAuthProviderRegistry;
    const { service } = createService({ registry });

    await expect(service.startLogin(AuthProvider.GOOGLE, "/")).rejects.toMatchObject({
      name: "AuthFlowError",
      code: "google_indisponivel",
    });
  });
});

describe("AuthService.handleCallback", () => {
  it("cria usuário, conta OAuth e sessão no primeiro login", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo, provider } = createService();
    const user = makeUser();
    const session = makeSession();
    vi.mocked(provider.exchangeCode).mockResolvedValue(makeProfile());
    vi.mocked(repo.findOAuthAccountByProviderAccount).mockResolvedValue(null);
    vi.mocked(repo.findOAuthAccountByEmail).mockResolvedValue(null);
    vi.mocked(repo.createUserWithOAuthAccount).mockResolvedValue(user);
    vi.mocked(repo.createRefreshSession).mockResolvedValue(session);

    const transactionToken = await makeTransaction();
    const result = await service.handleCallback(AuthProvider.GOOGLE, {
      code: "code-123",
      state: "state-1",
      transactionToken,
      originalUrl: CALLBACK_URL,
    });

    expect(provider.exchangeCode).toHaveBeenCalledWith({
      callbackUrl: new URL(`${PUBLIC_API_URL}${CALLBACK_URL}`),
      state: "state-1",
      nonce: "nonce-1",
      codeVerifier: "verifier-1",
    });
    expect(repo.findOAuthAccountByProviderAccount).toHaveBeenCalledWith(
      AuthProvider.GOOGLE,
      "google-sub-123",
    );
    expect(repo.findOAuthAccountByEmail).toHaveBeenCalledWith("maria@example.com");
    expect(repo.createUserWithOAuthAccount).toHaveBeenCalledWith({
      name: "Maria Silva",
      email: "maria@example.com",
      emailVerifiedAt: NOW,
      avatarUrl: "https://lh3.googleusercontent.com/a/foto",
      provider: AuthProvider.GOOGLE,
      providerAccountId: "google-sub-123",
    });
    expect(repo.createRefreshSession).toHaveBeenCalledTimes(1);
    const sessionInput = vi.mocked(repo.createRefreshSession).mock.calls[0]?.[0];
    expect(sessionInput).toMatchObject({
      userId: user.id,
      expiresAt: new Date(NOW.getTime() + REFRESH_TTL * 1000),
    });
    expect(sessionInput?.tokenHash).toBe(hashRefreshToken(result.refreshToken));

    expect(result.redirectTo).toBe(`${WEB_APP_URL}/produtos`);
    expect(result.accessMaxAgeSeconds).toBe(ACCESS_TTL);
    expect(result.refreshMaxAgeSeconds).toBe(REFRESH_TTL);
    expect(await verifyAccessToken(result.accessToken, SECRET)).toEqual({
      userId: user.id,
      sessionId: session.id,
    });
  });

  it("reaproveita a conta existente e atualiza nome, e-mail e foto no login seguinte", async () => {
    const { service, repo, provider } = createService();
    const existingUser = makeUser({ name: "Nome Antigo", avatarUrl: null });
    const updatedUser = makeUser({
      name: "Maria Nova",
      avatarUrl: "https://lh3.googleusercontent.com/a/nova",
    });
    const session = makeSession();
    vi.mocked(provider.exchangeCode).mockResolvedValue(
      makeProfile({
        email: "Maria.Nova@Example.com",
        name: "Maria Nova",
        avatarUrl: "https://lh3.googleusercontent.com/a/nova",
      }),
    );
    vi.mocked(repo.findOAuthAccountByProviderAccount).mockResolvedValue(
      makeOAuthAccount(existingUser),
    );
    vi.mocked(repo.updateUser).mockResolvedValue(updatedUser);
    vi.mocked(repo.createRefreshSession).mockResolvedValue(session);

    const result = await service.handleCallback(AuthProvider.GOOGLE, {
      code: "code-123",
      state: "state-1",
      transactionToken: await makeTransaction(),
      originalUrl: CALLBACK_URL,
    });

    expect(repo.updateUser).toHaveBeenCalledWith(existingUser.id, {
      name: "Maria Nova",
      avatarUrl: "https://lh3.googleusercontent.com/a/nova",
    });
    expect(repo.updateOAuthAccountEmail).toHaveBeenCalledWith(
      makeOAuthAccount(existingUser).id,
      "maria.nova@example.com",
      expect.any(Date),
    );
    expect(repo.findOAuthAccountByEmail).not.toHaveBeenCalled();
    expect(repo.createUserWithOAuthAccount).not.toHaveBeenCalled();
    expect(repo.createRefreshSession).toHaveBeenCalledWith(
      expect.objectContaining({ userId: existingUser.id }),
    );
    expect(result.redirectTo).toBe(`${WEB_APP_URL}/produtos`);
  });

  it("rejeita e-mail ausente ou não verificado sem criar usuário", async () => {
    const missingEmail = createService();
    vi.mocked(missingEmail.provider.exchangeCode).mockResolvedValue(makeProfile({ email: null }));
    await expect(
      missingEmail.service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: await makeTransaction(),
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "email_nao_verificado" });

    const unverified = createService();
    vi.mocked(unverified.provider.exchangeCode).mockResolvedValue(
      makeProfile({ emailVerified: false }),
    );
    await expect(
      unverified.service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: await makeTransaction(),
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "email_nao_verificado" });

    expect(missingEmail.repo.createUserWithOAuthAccount).not.toHaveBeenCalled();
    expect(unverified.repo.createUserWithOAuthAccount).not.toHaveBeenCalled();
  });

  it("não vincula automaticamente conta existente com o mesmo e-mail", async () => {
    const { service, repo, provider } = createService();
    vi.mocked(provider.exchangeCode).mockResolvedValue(makeProfile());
    vi.mocked(repo.findOAuthAccountByProviderAccount).mockResolvedValue(null);
    vi.mocked(repo.findOAuthAccountByEmail).mockResolvedValue(
      makeOAuthAccount(makeUser(), {
        id: "01940000-0000-7000-8000-000000000021",
        provider: AuthProvider.MICROSOFT,
        providerAccountId: "microsoft-sub-123",
      }),
    );

    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: await makeTransaction(),
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "conta_existente" });
    expect(repo.createUserWithOAuthAccount).not.toHaveBeenCalled();
  });

  it("converte conflito de unicidade do Prisma em conta_existente", async () => {
    const { service, repo, provider } = createService();
    vi.mocked(provider.exchangeCode).mockResolvedValue(makeProfile());
    vi.mocked(repo.findOAuthAccountByProviderAccount).mockResolvedValue(null);
    vi.mocked(repo.findOAuthAccountByEmail).mockResolvedValue(null);
    vi.mocked(repo.createUserWithOAuthAccount).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.1",
      }),
    );

    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: await makeTransaction(),
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "conta_existente" });
  });

  it("impede que a troca de e-mail de um vínculo ocupe o e-mail de outra conta", async () => {
    const { service, repo, provider } = createService();
    const existingUser = makeUser();
    vi.mocked(provider.exchangeCode).mockResolvedValue(
      makeProfile({ email: "maria.nova@example.com" }),
    );
    vi.mocked(repo.findOAuthAccountByProviderAccount).mockResolvedValue(
      makeOAuthAccount(existingUser),
    );
    vi.mocked(repo.updateOAuthAccountEmail).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "7.10.1",
      }),
    );

    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: await makeTransaction(),
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "conta_existente" });
    expect(repo.updateUser).not.toHaveBeenCalled();
    expect(repo.createRefreshSession).not.toHaveBeenCalled();
  });

  it("rejeita state divergente, transação ausente ou expirada", async () => {
    const { service, provider } = createService();
    vi.mocked(provider.exchangeCode).mockResolvedValue(makeProfile());
    const transactionToken = await makeTransaction();

    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-errado",
        transactionToken,
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ code: "sessao_invalida" });

    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: undefined,
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ code: "sessao_invalida" });

    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const expiringToken = await makeTransaction();
    vi.setSystemTime(new Date(NOW.getTime() + 11 * 60 * 1000));
    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        code: "code-123",
        state: "state-1",
        transactionToken: expiringToken,
        originalUrl: CALLBACK_URL,
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "sessao_invalida" });
    expect(provider.exchangeCode).not.toHaveBeenCalled();
  });

  it("mapeia access_denied para login_cancelado", async () => {
    const { service, provider } = createService();

    await expect(
      service.handleCallback(AuthProvider.GOOGLE, {
        error: "access_denied",
        originalUrl: "/api/v1/auth/google/callback?error=access_denied",
      }),
    ).rejects.toMatchObject({ name: "AuthFlowError", code: "login_cancelado" });
    expect(provider.exchangeCode).not.toHaveBeenCalled();
  });
});

describe("AuthService.getMe", () => {
  it("retorna o usuário com telefone, endereço e provedores vinculados", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const user = makeUser({
      phone: "11912345678",
      addressPostalCode: "01001000",
      addressStreet: "Praça da Sé",
      addressNumber: "100",
      addressComplement: "Sala 1",
      addressNeighborhood: "Sé",
      addressCity: "São Paulo",
      addressState: "SP",
    });
    const googleAccount = makeOAuthAccount(user);
    const microsoftAccount = makeOAuthAccount(user, {
      id: "01940000-0000-7000-8000-000000000021",
      provider: AuthProvider.MICROSOFT,
      providerAccountId: "microsoft-sub-123",
      email: "maria@outlook.com",
    });
    vi.mocked(repo.findUserById).mockResolvedValue({
      ...user,
      oauthAccounts: [microsoftAccount, googleAccount],
    });
    const token = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
      now: NOW,
    });

    await expect(service.getMe(token)).resolves.toEqual({
      id: user.id,
      name: user.name,
      role: UserRole.CUSTOMER,
      email: googleAccount.email,
      avatarUrl: user.avatarUrl,
      phone: "11912345678",
      address: {
        postalCode: "01001000",
        street: "Praça da Sé",
        number: "100",
        complement: "Sala 1",
        neighborhood: "Sé",
        city: "São Paulo",
        state: "SP",
      },
      providers: [
        { provider: AuthProvider.GOOGLE, email: "maria@example.com" },
        { provider: AuthProvider.MICROSOFT, email: "maria@outlook.com" },
      ],
    });
    expect(repo.findUserById).toHaveBeenCalledWith(user.id);
  });

  it("retorna endereço nulo quando o usuário ainda não preencheu", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const user = makeUser();
    vi.mocked(repo.findUserById).mockResolvedValue({ ...user, oauthAccounts: [] });
    const token = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
      now: NOW,
    });

    const result = await service.getMe(token);
    expect(result.phone).toBeNull();
    expect(result.address).toBeNull();
    expect(result.providers).toEqual([]);
  });

  it("rejeita token ausente, inválido ou expirado", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const user = makeUser();
    vi.mocked(repo.findUserById).mockResolvedValue({ ...user, oauthAccounts: [] });

    await expect(service.getMe(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.getMe("token-invalido")).rejects.toBeInstanceOf(UnauthorizedException);

    const token = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: 10,
      now: NOW,
    });
    vi.setSystemTime(new Date(NOW.getTime() + 11_000));
    await expect(service.getMe(token)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe("AuthService.updateProfile", () => {
  const address = {
    postalCode: "01001000",
    street: "Praça da Sé",
    number: "100",
    complement: null,
    neighborhood: "Sé",
    city: "São Paulo",
    state: "SP" as const,
  };

  it("atualiza nome, telefone e endereço e retorna o perfil atualizado", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const user = makeUser();
    const account = makeOAuthAccount(user);
    const updatedUser = makeUser({
      name: "Maria Souza",
      phone: "11912345678",
      addressPostalCode: address.postalCode,
      addressStreet: address.street,
      addressNumber: address.number,
      addressComplement: null,
      addressNeighborhood: address.neighborhood,
      addressCity: address.city,
      addressState: address.state,
    });
    vi.mocked(repo.findUserById).mockResolvedValue({ ...user, oauthAccounts: [account] });
    vi.mocked(repo.updateUserProfile).mockResolvedValue(updatedUser);
    const token = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
      now: NOW,
    });

    const result = await service.updateProfile(token, {
      name: "Maria Souza",
      phone: "11912345678",
      address,
    });

    expect(repo.updateUserProfile).toHaveBeenCalledWith(user.id, {
      name: "Maria Souza",
      phone: "11912345678",
      address,
    });
    expect(result).toEqual({
      id: user.id,
      name: "Maria Souza",
      role: UserRole.CUSTOMER,
      email: account.email,
      avatarUrl: user.avatarUrl,
      phone: "11912345678",
      address,
      providers: [{ provider: AuthProvider.GOOGLE, email: account.email }],
    });
  });

  it("limpa telefone e endereço quando recebe null", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const user = makeUser({
      phone: "11912345678",
      addressPostalCode: address.postalCode,
      addressStreet: address.street,
      addressNumber: address.number,
      addressNeighborhood: address.neighborhood,
      addressCity: address.city,
      addressState: address.state,
    });
    vi.mocked(repo.findUserById).mockResolvedValue({ ...user, oauthAccounts: [] });
    vi.mocked(repo.updateUserProfile).mockResolvedValue(makeUser({ name: user.name, phone: null }));
    const token = await issueAccessToken({
      userId: user.id,
      sessionId: makeSession().id,
      secret: SECRET,
      ttlSeconds: ACCESS_TTL,
      now: NOW,
    });

    const result = await service.updateProfile(token, {
      name: user.name,
      phone: null,
      address: null,
    });

    expect(repo.updateUserProfile).toHaveBeenCalledWith(user.id, {
      name: user.name,
      phone: null,
      address: null,
    });
    expect(result.phone).toBeNull();
    expect(result.address).toBeNull();
  });

  it("rejeita atualização sem sessão válida", async () => {
    const { service, repo } = createService();

    await expect(
      service.updateProfile(undefined, { name: "Maria Souza", phone: null, address: null }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repo.updateUserProfile).not.toHaveBeenCalled();
  });
});

describe("AuthService.refresh", () => {
  it("rotaciona o refresh token e emite novo access token mantendo o prazo absoluto", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const user = makeUser();
    const session = makeSession({
      expiresAt: new Date(NOW.getTime() + 3 * 24 * 60 * 60 * 1000),
    });
    vi.mocked(repo.findRefreshSessionByTokenHash).mockResolvedValue({ ...session, user });
    vi.mocked(repo.rotateRefreshSession).mockResolvedValue(true);
    const currentToken = "refresh-token-atual";

    const result = await service.refresh(currentToken);

    expect(result.refreshToken).not.toBe(currentToken);
    expect(repo.rotateRefreshSession).toHaveBeenCalledWith({
      sessionId: session.id,
      currentTokenHash: hashRefreshToken(currentToken),
      nextTokenHash: hashRefreshToken(result.refreshToken),
      now: NOW,
    });
    expect(result.accessMaxAgeSeconds).toBe(ACCESS_TTL);
    expect(result.refreshMaxAgeSeconds).toBe(3 * 24 * 60 * 60);
    expect(await verifyAccessToken(result.accessToken, SECRET)).toEqual({
      userId: user.id,
      sessionId: session.id,
    });
  });

  it("revoga a sessão quando detecta reutilização do refresh token anterior", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const session = makeSession();
    vi.mocked(repo.findRefreshSessionByTokenHash).mockResolvedValue(null);
    vi.mocked(repo.findRefreshSessionByPreviousTokenHash).mockResolvedValue(session);

    await expect(service.refresh("token-antigo")).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repo.revokeRefreshSessionById).toHaveBeenCalledWith(session.id, NOW);
    expect(repo.rotateRefreshSession).not.toHaveBeenCalled();
  });

  it("rejeita refresh expirado, revogado, corrida de rotação e ausente", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    const expired = createService();
    const expiredSession = makeSession({ expiresAt: new Date(NOW.getTime() - 1000) });
    vi.mocked(expired.repo.findRefreshSessionByTokenHash).mockResolvedValue({
      ...expiredSession,
      user: makeUser(),
    });
    await expect(expired.service.refresh("token")).rejects.toBeInstanceOf(UnauthorizedException);
    expect(expired.repo.revokeRefreshSessionById).toHaveBeenCalledWith(expiredSession.id, NOW);

    const revoked = createService();
    const revokedSession = makeSession({ revokedAt: NOW });
    vi.mocked(revoked.repo.findRefreshSessionByTokenHash).mockResolvedValue({
      ...revokedSession,
      user: makeUser(),
    });
    await expect(revoked.service.refresh("token")).rejects.toBeInstanceOf(UnauthorizedException);
    expect(revoked.repo.revokeRefreshSessionById).not.toHaveBeenCalled();

    const raced = createService();
    const racedSession = makeSession();
    vi.mocked(raced.repo.findRefreshSessionByTokenHash).mockResolvedValue({
      ...racedSession,
      user: makeUser(),
    });
    vi.mocked(raced.repo.rotateRefreshSession).mockResolvedValue(false);
    await expect(raced.service.refresh("token")).rejects.toBeInstanceOf(UnauthorizedException);
    expect(raced.repo.revokeRefreshSessionById).toHaveBeenCalledWith(racedSession.id, NOW);

    const missing = createService();
    await expect(missing.service.refresh(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(missing.repo.findRefreshSessionByTokenHash).not.toHaveBeenCalled();
  });
});

describe("AuthService.logout", () => {
  it("revoga a sessão associada ao refresh token atual ou anterior", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { service, repo } = createService();
    const session = makeSession();
    vi.mocked(repo.findRefreshSessionByTokenOrPreviousHash).mockResolvedValue(session);

    await service.logout("refresh-token");

    expect(repo.findRefreshSessionByTokenOrPreviousHash).toHaveBeenCalledWith(
      hashRefreshToken("refresh-token"),
    );
    expect(repo.revokeRefreshSessionById).toHaveBeenCalledWith(session.id, NOW);
  });

  it("não falha quando não há refresh token ou sessão", async () => {
    const { service, repo } = createService();

    await expect(service.logout(undefined)).resolves.toBeUndefined();
    expect(repo.findRefreshSessionByTokenOrPreviousHash).not.toHaveBeenCalled();

    vi.mocked(repo.findRefreshSessionByTokenOrPreviousHash).mockResolvedValue(null);
    await expect(service.logout("token-desconhecido")).resolves.toBeUndefined();
    expect(repo.revokeRefreshSessionById).not.toHaveBeenCalled();
  });
});

describe("AuthFlowError", () => {
  it("expõe o código do erro de fluxo", () => {
    const error = new AuthFlowError("conta_existente");
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("conta_existente");
  });
});
