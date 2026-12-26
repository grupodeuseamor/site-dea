import type { AuthProvider } from "../../generated/prisma/client.js";

export interface OAuthAuthorizationRequest {
  url: URL;
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface OAuthCallbackInput {
  callbackUrl: URL;
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface OAuthUserProfile {
  provider: AuthProvider;
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}

export interface OAuthProvider {
  readonly provider: AuthProvider;
  createAuthorizationRequest(): Promise<OAuthAuthorizationRequest>;
  exchangeCode(input: OAuthCallbackInput): Promise<OAuthUserProfile>;
}
