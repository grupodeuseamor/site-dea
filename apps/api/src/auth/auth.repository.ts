import { Injectable } from "@nestjs/common";
import type {
  AuthProvider,
  OAuthAccount,
  RefreshSession,
  User,
} from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";

export interface CreateUserWithOAuthAccountInput {
  name: string;
  email: string;
  emailVerifiedAt: Date;
  avatarUrl: string | null;
  provider: AuthProvider;
  providerAccountId: string;
}

export interface UpdateUserInput {
  name: string;
  avatarUrl: string | null;
}

export interface UpdateUserProfileInput {
  name: string;
  phone: string | null;
  address: {
    postalCode: string;
    street: string;
    number: string;
    complement: string | null;
    neighborhood: string;
    city: string;
    state: string;
  } | null;
}

export type UserWithOAuthAccounts = User & { oauthAccounts: OAuthAccount[] };

export interface CreateRefreshSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RotateRefreshSessionInput {
  sessionId: string;
  currentTokenHash: string;
  nextTokenHash: string;
  now: Date;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findOAuthAccountByProviderAccount(
    provider: AuthProvider,
    providerAccountId: string,
  ): Promise<(OAuthAccount & { user: User }) | null> {
    return withSpan("auth.repository.findOAuthAccount", { "auth.provider": provider }, () =>
      this.prisma.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: { provider, providerAccountId },
        },
        include: { user: true },
      }),
    );
  }

  async findOAuthAccountByEmail(email: string): Promise<OAuthAccount | null> {
    return withSpan("auth.repository.findOAuthAccountByEmail", {}, () =>
      this.prisma.oAuthAccount.findUnique({ where: { email } }),
    );
  }

  async findUserById(id: string): Promise<UserWithOAuthAccounts | null> {
    return withSpan("auth.repository.findUserById", {}, () =>
      this.prisma.user.findUnique({
        where: { id },
        include: { oauthAccounts: true },
      }),
    );
  }

  async createUserWithOAuthAccount(input: CreateUserWithOAuthAccountInput): Promise<User> {
    return withSpan(
      "auth.repository.createUserWithOAuthAccount",
      { "auth.provider": input.provider },
      () =>
        this.prisma.user.create({
          data: {
            name: input.name,
            avatarUrl: input.avatarUrl,
            oauthAccounts: {
              create: {
                provider: input.provider,
                providerAccountId: input.providerAccountId,
                email: input.email,
                emailVerifiedAt: input.emailVerifiedAt,
              },
            },
          },
        }),
    );
  }

  async updateUser(id: string, input: UpdateUserInput): Promise<User> {
    return withSpan("auth.repository.updateUser", {}, () =>
      this.prisma.user.update({
        where: { id },
        data: {
          name: input.name,
          avatarUrl: input.avatarUrl,
        },
      }),
    );
  }

  async updateOAuthAccountEmail(
    accountId: string,
    email: string,
    emailVerifiedAt: Date,
  ): Promise<void> {
    await withSpan("auth.repository.updateOAuthAccountEmail", {}, () =>
      this.prisma.oAuthAccount.update({
        where: { id: accountId },
        data: { email, emailVerifiedAt },
      }),
    );
  }

  async updateUserProfile(id: string, input: UpdateUserProfileInput): Promise<User> {
    return withSpan("auth.repository.updateUserProfile", {}, () =>
      this.prisma.user.update({
        where: { id },
        data: {
          name: input.name,
          phone: input.phone,
          addressPostalCode: input.address?.postalCode ?? null,
          addressStreet: input.address?.street ?? null,
          addressNumber: input.address?.number ?? null,
          addressComplement: input.address?.complement ?? null,
          addressNeighborhood: input.address?.neighborhood ?? null,
          addressCity: input.address?.city ?? null,
          addressState: input.address?.state ?? null,
        },
      }),
    );
  }

  async createRefreshSession(input: CreateRefreshSessionInput): Promise<RefreshSession> {
    return withSpan("auth.repository.createRefreshSession", {}, () =>
      this.prisma.refreshSession.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      }),
    );
  }

  async findRefreshSessionByTokenHash(
    tokenHash: string,
  ): Promise<(RefreshSession & { user: User }) | null> {
    return withSpan("auth.repository.findRefreshSessionByTokenHash", {}, () =>
      this.prisma.refreshSession.findUnique({
        where: { tokenHash },
        include: { user: true },
      }),
    );
  }

  async findRefreshSessionByPreviousTokenHash(
    previousTokenHash: string,
  ): Promise<RefreshSession | null> {
    return withSpan("auth.repository.findRefreshSessionByPreviousTokenHash", {}, () =>
      this.prisma.refreshSession.findUnique({
        where: { previousTokenHash },
      }),
    );
  }

  async findRefreshSessionByTokenOrPreviousHash(tokenHash: string): Promise<RefreshSession | null> {
    return withSpan("auth.repository.findRefreshSessionByTokenOrPreviousHash", {}, () =>
      this.prisma.refreshSession.findFirst({
        where: {
          OR: [{ tokenHash }, { previousTokenHash: tokenHash }],
        },
      }),
    );
  }

  async rotateRefreshSession(input: RotateRefreshSessionInput): Promise<boolean> {
    return withSpan("auth.repository.rotateRefreshSession", {}, async () => {
      const result = await this.prisma.refreshSession.updateMany({
        where: {
          id: input.sessionId,
          tokenHash: input.currentTokenHash,
          revokedAt: null,
          expiresAt: { gt: input.now },
        },
        data: {
          tokenHash: input.nextTokenHash,
          previousTokenHash: input.currentTokenHash,
        },
      });
      return result.count === 1;
    });
  }

  async revokeRefreshSessionById(sessionId: string, now: Date): Promise<void> {
    await withSpan("auth.repository.revokeRefreshSessionById", {}, () =>
      this.prisma.refreshSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
    );
  }
}
