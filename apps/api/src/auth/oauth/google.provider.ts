import * as client from "openid-client";
import { AuthProvider } from "../../generated/prisma/client.js";
import type {
  OAuthAuthorizationRequest,
  OAuthCallbackInput,
  OAuthProvider,
  OAuthUserProfile,
} from "./oauth-provider.js";

const GOOGLE_DISCOVERY_URL = new URL(
  "https://accounts.google.com/.well-known/openid-configuration",
);
const GOOGLE_SCOPES = "openid email profile";

export interface GoogleOAuthProviderOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** Provedor OIDC do Google. A descoberta e as chaves ficam em cache no próprio openid-client. */
export class GoogleOAuthProvider implements OAuthProvider {
  readonly provider = AuthProvider.GOOGLE;
  private configuration: Promise<client.Configuration> | null = null;

  constructor(private readonly options: GoogleOAuthProviderOptions) {}

  async createAuthorizationRequest(): Promise<OAuthAuthorizationRequest> {
    const configuration = await this.getConfiguration();
    const state = client.randomState();
    const nonce = client.randomNonce();
    const codeVerifier = client.randomPKCECodeVerifier();
    const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);

    const url = client.buildAuthorizationUrl(configuration, {
      redirect_uri: this.options.redirectUri,
      scope: GOOGLE_SCOPES,
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });

    return { url, state, nonce, codeVerifier };
  }

  async exchangeCode(input: OAuthCallbackInput): Promise<OAuthUserProfile> {
    const configuration = await this.getConfiguration();
    const tokens = await client.authorizationCodeGrant(configuration, input.callbackUrl, {
      expectedState: input.state,
      expectedNonce: input.nonce,
      pkceCodeVerifier: input.codeVerifier,
      idTokenExpected: true,
    });

    const claims = tokens.claims();
    if (!claims) {
      throw new Error("O Google não retornou os dados do usuário.");
    }

    const email = typeof claims.email === "string" && claims.email.trim() ? claims.email : null;
    const name =
      typeof claims.name === "string" && claims.name.trim()
        ? claims.name.trim()
        : (email?.split("@")[0] ?? "Usuário");

    return {
      provider: AuthProvider.GOOGLE,
      providerAccountId: claims.sub,
      email,
      emailVerified: claims.email_verified === true,
      name,
      avatarUrl: typeof claims.picture === "string" && claims.picture ? claims.picture : null,
    };
  }

  private getConfiguration(): Promise<client.Configuration> {
    if (!this.configuration) {
      this.configuration = client
        .discovery(GOOGLE_DISCOVERY_URL, this.options.clientId, this.options.clientSecret)
        .catch((error: unknown) => {
          this.configuration = null;
          throw error;
        });
    }
    return this.configuration;
  }
}
