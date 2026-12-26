import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER } from "./auth.constants.js";
import { deriveAuthKey } from "./auth.keys.js";

const accessTokenPayloadSchema = z.object({
  sub: z.string().min(1),
  sid: z.string().min(1),
});

export interface AccessTokenInput {
  userId: string;
  sessionId: string;
  secret: string;
  ttlSeconds: number;
  now?: Date;
}

export interface VerifiedAccessToken {
  userId: string;
  sessionId: string;
}

export async function issueAccessToken(input: AccessTokenInput): Promise<string> {
  const issuedAt = Math.floor((input.now ?? new Date()).getTime() / 1000);
  return new SignJWT({ sid: input.sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setIssuer(ACCESS_TOKEN_ISSUER)
    .setAudience(ACCESS_TOKEN_AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + input.ttlSeconds)
    .sign(deriveAuthKey(input.secret, "access-token"));
}

export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<VerifiedAccessToken | null> {
  try {
    const { payload } = await jwtVerify(token, deriveAuthKey(secret, "access-token"), {
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      algorithms: ["HS256"],
    });
    const parsed = accessTokenPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      return null;
    }
    return { userId: parsed.data.sub, sessionId: parsed.data.sid };
  } catch {
    return null;
  }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
