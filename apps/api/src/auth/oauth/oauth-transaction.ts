import { EncryptJWT, jwtDecrypt } from "jose";
import { z } from "zod";
import { OAUTH_TRANSACTION_TTL_SECONDS } from "../auth.constants.js";
import { deriveAuthKey } from "../auth.keys.js";
import { AuthProvider } from "../../generated/prisma/client.js";

const oauthTransactionSchema = z.object({
  provider: z.enum(AuthProvider),
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(1),
  returnTo: z.string().min(1),
});

export type OAuthTransaction = z.infer<typeof oauthTransactionSchema>;

export async function encryptOAuthTransaction(
  transaction: OAuthTransaction,
  secret: string,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new EncryptJWT({ ...transaction })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt(now)
    .setExpirationTime(now + OAUTH_TRANSACTION_TTL_SECONDS)
    .encrypt(deriveAuthKey(secret, "oauth-transaction"));
}

export async function decryptOAuthTransaction(
  token: string,
  secret: string,
): Promise<OAuthTransaction | null> {
  try {
    const { payload } = await jwtDecrypt(token, deriveAuthKey(secret, "oauth-transaction"), {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    const parsed = oauthTransactionSchema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
