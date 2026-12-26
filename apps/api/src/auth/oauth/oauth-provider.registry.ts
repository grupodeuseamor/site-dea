import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema.js";
import { AuthProvider } from "../../generated/prisma/client.js";
import { GoogleOAuthProvider } from "./google.provider.js";
import type { OAuthProvider } from "./oauth-provider.js";

/** Registra apenas os provedores OAuth que têm credenciais configuradas no ambiente. */
@Injectable()
export class OAuthProviderRegistry {
  private readonly providers = new Map<AuthProvider, OAuthProvider>();

  constructor(config: ConfigService<Env, true>) {
    const publicApiUrl = config.get("PUBLIC_API_URL", { infer: true });
    const googleClientId = config.get("GOOGLE_CLIENT_ID", { infer: true });
    const googleClientSecret = config.get("GOOGLE_CLIENT_SECRET", { infer: true });

    if (googleClientId && googleClientSecret) {
      this.providers.set(
        AuthProvider.GOOGLE,
        new GoogleOAuthProvider({
          clientId: googleClientId,
          clientSecret: googleClientSecret,
          redirectUri: `${publicApiUrl}/api/v1/auth/google/callback`,
        }),
      );
    }
  }

  get(provider: AuthProvider): OAuthProvider | undefined {
    return this.providers.get(provider);
  }
}
