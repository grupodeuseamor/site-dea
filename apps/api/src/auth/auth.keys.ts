import { hkdfSync } from "node:crypto";

type AuthKeyPurpose = "access-token" | "oauth-transaction";

/** Deriva chaves independentes a partir de AUTH_SECRET (HKDF-SHA-256). */
export function deriveAuthKey(secret: string, purpose: AuthKeyPurpose): Uint8Array {
  const derived = hkdfSync(
    "sha256",
    Buffer.from(secret, "utf8"),
    Buffer.alloc(0),
    Buffer.from(`dea-auth:${purpose}`, "utf8"),
    32,
  );
  return new Uint8Array(derived);
}
