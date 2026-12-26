import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isPrismaErrorCode } from "../common/prisma/prisma-error.js";
import type { Env } from "../config/env.schema.js";
import { AuthProvider, type User } from "../generated/prisma/client.js";
import { type AuthMetricProvider, observeAuthOperation } from "../telemetry/auth-metrics.js";
import { withSpan } from "../telemetry/telemetry.js";
import { AuthFlowError } from "./auth.errors.js";
import { toAuthUserResponse } from "./auth.mapper.js";
import { AuthRepository, type UserWithOAuthAccounts } from "./auth.repository.js";
import { sanitizeReturnTo } from "./auth.return-to.js";
import type { AuthUserResponse, UpdateProfileInput } from "./auth.schema.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  issueAccessToken,
  verifyAccessToken,
} from "./auth.tokens.js";
import type { OAuthProvider, OAuthUserProfile } from "./oauth/oauth-provider.js";
import { OAuthProviderRegistry } from "./oauth/oauth-provider.registry.js";
import { decryptOAuthTransaction, encryptOAuthTransaction } from "./oauth/oauth-transaction.js";

export interface StartLoginResult {
  authorizationUrl: string;
  transactionToken: string;
}

export interface HandleCallbackInput {
  code?: string;
  state?: string;
  error?: string;
  transactionToken?: string;
  originalUrl: string;
}

export interface HandleCallbackResult {
  redirectTo: string;
  accessToken: string;
  refreshToken: string;
  accessMaxAgeSeconds: number;
  refreshMaxAgeSeconds: number;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  accessMaxAgeSeconds: number;
  refreshMaxAgeSeconds: number;
}

function metricProviderFor(provider: AuthProvider): AuthMetricProvider {
  switch (provider) {
    case AuthProvider.GOOGLE:
      return "google";
    case AuthProvider.MICROSOFT:
      return "microsoft";
    default:
      return "session";
  }
}

function unavailableErrorFor(provider: AuthProvider): AuthFlowError {
  if (provider === AuthProvider.GOOGLE) {
    return new AuthFlowError("google_indisponivel");
  }
  return new AuthFlowError("erro_inesperado");
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly providerRegistry: OAuthProviderRegistry,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async startLogin(provider: AuthProvider, returnToInput: unknown): Promise<StartLoginResult> {
    const metricProvider = metricProviderFor(provider);

    return observeAuthOperation(metricProvider, "login_start", () =>
      withSpan(
        "auth.service.startLogin",
        { "auth.provider": metricProvider, "auth.operation": "login_start" },
        async () => {
          const webAppUrl = this.config.get("WEB_APP_URL", { infer: true });
          const returnTo = sanitizeReturnTo(returnToInput, webAppUrl);
          const oauthProvider = this.requireProvider(provider);
          const secret = this.requireSecret();
          const authorizationRequest = await withSpan(
            "auth.oauth.createAuthorizationRequest",
            { "auth.provider": metricProvider },
            () => oauthProvider.createAuthorizationRequest(),
          );
          const transactionToken = await encryptOAuthTransaction(
            {
              provider,
              state: authorizationRequest.state,
              nonce: authorizationRequest.nonce,
              codeVerifier: authorizationRequest.codeVerifier,
              returnTo,
            },
            secret,
          );

          return {
            authorizationUrl: authorizationRequest.url.toString(),
            transactionToken,
          };
        },
      ),
    );
  }

  async handleCallback(
    provider: AuthProvider,
    input: HandleCallbackInput,
  ): Promise<HandleCallbackResult> {
    const metricProvider = metricProviderFor(provider);

    return observeAuthOperation(metricProvider, "callback", () =>
      withSpan(
        "auth.service.handleCallback",
        { "auth.provider": metricProvider, "auth.operation": "callback" },
        async () => {
          if (input.error) {
            throw new AuthFlowError(
              input.error === "access_denied" ? "login_cancelado" : "erro_inesperado",
            );
          }

          if (!input.transactionToken) {
            throw new AuthFlowError("sessao_invalida");
          }

          const secret = this.requireSecret();
          const transaction = await decryptOAuthTransaction(input.transactionToken, secret);
          if (!transaction || transaction.provider !== provider) {
            throw new AuthFlowError("sessao_invalida");
          }
          if (!input.code || !input.state || input.state !== transaction.state) {
            throw new AuthFlowError("sessao_invalida");
          }

          const oauthProvider = this.requireProvider(provider);
          const publicApiUrl = this.config.get("PUBLIC_API_URL", { infer: true });
          const callbackUrl = new URL(input.originalUrl, publicApiUrl);

          const profile = await withSpan(
            "auth.oauth.exchangeCode",
            { "auth.provider": metricProvider },
            () =>
              oauthProvider.exchangeCode({
                callbackUrl,
                state: transaction.state,
                nonce: transaction.nonce,
                codeVerifier: transaction.codeVerifier,
              }),
          );

          const user = await this.resolveUser(profile);

          const now = new Date();
          const accessTtlSeconds = this.config.get("AUTH_ACCESS_TTL_SECONDS", { infer: true });
          const refreshTtlSeconds = this.config.get("AUTH_REFRESH_TTL_SECONDS", { infer: true });
          const refreshToken = generateRefreshToken();
          const expiresAt = new Date(now.getTime() + refreshTtlSeconds * 1000);

          const session = await this.authRepository.createRefreshSession({
            userId: user.id,
            tokenHash: hashRefreshToken(refreshToken),
            expiresAt,
          });

          const accessToken = await issueAccessToken({
            userId: user.id,
            sessionId: session.id,
            secret,
            ttlSeconds: accessTtlSeconds,
            now,
          });

          const webAppUrl = this.config.get("WEB_APP_URL", { infer: true });
          const returnTo = sanitizeReturnTo(transaction.returnTo, webAppUrl);
          const redirectTo = new URL(returnTo, webAppUrl).toString();

          this.logger.log({ userId: user.id, sessionId: session.id }, "Login concluído");

          return {
            redirectTo,
            accessToken,
            refreshToken,
            accessMaxAgeSeconds: accessTtlSeconds,
            refreshMaxAgeSeconds: refreshTtlSeconds,
          };
        },
      ),
    );
  }

  async getMe(accessToken: string | undefined): Promise<AuthUserResponse> {
    return observeAuthOperation("session", "me", () =>
      withSpan(
        "auth.service.getMe",
        { "auth.provider": "session", "auth.operation": "me" },
        async () => {
          const user = await this.authenticate(accessToken);
          return toAuthUserResponse(user, user.oauthAccounts);
        },
      ),
    );
  }

  async updateProfile(
    accessToken: string | undefined,
    input: UpdateProfileInput,
  ): Promise<AuthUserResponse> {
    return observeAuthOperation("session", "profile_update", () =>
      withSpan(
        "auth.service.updateProfile",
        { "auth.provider": "session", "auth.operation": "profile_update" },
        async () => {
          const user = await this.authenticate(accessToken);
          const updated = await this.authRepository.updateUserProfile(user.id, {
            name: input.name,
            phone: input.phone,
            address: input.address,
          });
          this.logger.log({ userId: user.id }, "Perfil atualizado");
          return toAuthUserResponse(updated, user.oauthAccounts);
        },
      ),
    );
  }

  async refresh(refreshToken: string | undefined): Promise<RefreshResult> {
    return observeAuthOperation("session", "refresh", () =>
      withSpan(
        "auth.service.refresh",
        { "auth.provider": "session", "auth.operation": "refresh" },
        async () => {
          const secret = this.getSessionSecret();
          if (!refreshToken) {
            throw new UnauthorizedException("Sessão expirada ou inválida.");
          }

          const currentTokenHash = hashRefreshToken(refreshToken);
          const session = await this.authRepository.findRefreshSessionByTokenHash(currentTokenHash);
          const now = new Date();

          if (!session) {
            const reusedSession =
              await this.authRepository.findRefreshSessionByPreviousTokenHash(currentTokenHash);
            if (reusedSession) {
              await this.authRepository.revokeRefreshSessionById(reusedSession.id, now);
              this.logger.warn(
                { userId: reusedSession.userId, sessionId: reusedSession.id },
                "Reutilização de refresh token detectada; sessão revogada",
              );
            }
            throw new UnauthorizedException("Sessão expirada ou inválida.");
          }

          if (session.revokedAt || session.expiresAt.getTime() <= now.getTime()) {
            if (!session.revokedAt) {
              await this.authRepository.revokeRefreshSessionById(session.id, now);
            }
            throw new UnauthorizedException("Sessão expirada ou inválida.");
          }

          const nextRefreshToken = generateRefreshToken();
          const rotated = await this.authRepository.rotateRefreshSession({
            sessionId: session.id,
            currentTokenHash,
            nextTokenHash: hashRefreshToken(nextRefreshToken),
            now,
          });
          if (!rotated) {
            await this.authRepository.revokeRefreshSessionById(session.id, now);
            throw new UnauthorizedException("Sessão expirada ou inválida.");
          }

          const accessTtlSeconds = this.config.get("AUTH_ACCESS_TTL_SECONDS", { infer: true });
          const accessToken = await issueAccessToken({
            userId: session.userId,
            sessionId: session.id,
            secret,
            ttlSeconds: accessTtlSeconds,
            now,
          });
          const remainingRefreshSeconds = Math.max(
            1,
            Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000),
          );

          return {
            accessToken,
            refreshToken: nextRefreshToken,
            accessMaxAgeSeconds: accessTtlSeconds,
            refreshMaxAgeSeconds: remainingRefreshSeconds,
          };
        },
      ),
    );
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    return observeAuthOperation("session", "logout", () =>
      withSpan(
        "auth.service.logout",
        { "auth.provider": "session", "auth.operation": "logout" },
        async () => {
          if (!refreshToken) {
            return;
          }

          const session = await this.authRepository.findRefreshSessionByTokenOrPreviousHash(
            hashRefreshToken(refreshToken),
          );
          if (!session) {
            return;
          }

          await this.authRepository.revokeRefreshSessionById(session.id, new Date());
          this.logger.log({ userId: session.userId, sessionId: session.id }, "Logout efetuado");
        },
      ),
    );
  }

  private async resolveUser(profile: OAuthUserProfile): Promise<User> {
    const email = profile.email?.trim().toLowerCase();
    if (!email || !profile.emailVerified) {
      throw new AuthFlowError("email_nao_verificado");
    }

    const name = profile.name.trim() || (email.split("@")[0] ?? "Usuário");
    const verifiedAt = new Date();
    const existingAccount = await this.authRepository.findOAuthAccountByProviderAccount(
      profile.provider,
      profile.providerAccountId,
    );

    if (existingAccount) {
      try {
        await this.authRepository.updateOAuthAccountEmail(existingAccount.id, email, verifiedAt);
        return await this.authRepository.updateUser(existingAccount.userId, {
          name,
          avatarUrl: profile.avatarUrl,
        });
      } catch (error) {
        if (isPrismaErrorCode(error, "P2002")) {
          throw new AuthFlowError("conta_existente");
        }
        throw error;
      }
    }

    const accountWithSameEmail = await this.authRepository.findOAuthAccountByEmail(email);
    if (accountWithSameEmail) {
      throw new AuthFlowError("conta_existente");
    }

    try {
      return await this.authRepository.createUserWithOAuthAccount({
        name,
        email,
        emailVerifiedAt: verifiedAt,
        avatarUrl: profile.avatarUrl,
        provider: profile.provider,
        providerAccountId: profile.providerAccountId,
      });
    } catch (error) {
      if (isPrismaErrorCode(error, "P2002")) {
        throw new AuthFlowError("conta_existente");
      }
      throw error;
    }
  }

  private requireProvider(provider: AuthProvider): OAuthProvider {
    const oauthProvider = this.providerRegistry.get(provider);
    if (!oauthProvider) {
      throw unavailableErrorFor(provider);
    }
    return oauthProvider;
  }

  private requireSecret(): string {
    const secret = this.config.get("AUTH_SECRET", { infer: true });
    if (!secret) {
      throw new AuthFlowError("erro_inesperado");
    }
    return secret;
  }

  authenticateAccessToken(accessToken: string | undefined): Promise<UserWithOAuthAccounts> {
    return this.authenticate(accessToken);
  }

  private async authenticate(accessToken: string | undefined): Promise<UserWithOAuthAccounts> {
    const secret = this.getSessionSecret();
    if (!accessToken) {
      throw new UnauthorizedException("Sessão inválida ou expirada.");
    }

    const verified = await verifyAccessToken(accessToken, secret);
    if (!verified) {
      throw new UnauthorizedException("Sessão inválida ou expirada.");
    }

    const user = await this.authRepository.findUserById(verified.userId);
    if (!user) {
      throw new UnauthorizedException("Sessão inválida ou expirada.");
    }

    return user;
  }

  private getSessionSecret(): string {
    const secret = this.config.get("AUTH_SECRET", { infer: true });
    if (!secret) {
      throw new UnauthorizedException("Sessão inválida ou expirada.");
    }
    return secret;
  }
}
