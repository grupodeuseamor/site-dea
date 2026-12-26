import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getApiBaseUrl } from "@/lib/api/client";
import { type AuthUser, isAuthUser } from "@/lib/auth";

export const ACCESS_COOKIE_NAME = "dea_access";

/** Lê o valor de `dea_access` em um header `Cookie` bruto. */
export function readAccessTokenFromCookieHeader(header: string | null): string | undefined {
  if (!header) {
    return undefined;
  }
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const name = part.slice(0, separator).trim();
    if (name !== ACCESS_COOKIE_NAME) {
      continue;
    }
    const value = part.slice(separator + 1).trim();
    return value.length > 0 ? value : undefined;
  }
  return undefined;
}

/** Header `Cookie` com o access token da requisição atual, quando existe. */
export async function accessCookieHeader(): Promise<string | undefined> {
  const store = await cookies();
  const token = store.get(ACCESS_COOKIE_NAME)?.value;
  if (!token) {
    return undefined;
  }
  return `${ACCESS_COOKIE_NAME}=${token}`;
}

/**
 * Usuário da sessão atual, deduplicado no mesmo request.
 * `null` cobre cookie ausente, sessão inválida e falha ao falar com a API.
 */
export const getServerAuthUser = cache(async (): Promise<AuthUser | null> => {
  const baseUrl = getApiBaseUrl();
  const cookie = await accessCookieHeader();
  if (!baseUrl || !cookie) {
    return null;
  }

  try {
    const response = await fetch(`${baseUrl}/auth/me`, {
      method: "GET",
      headers: { Accept: "application/json", Cookie: cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return null;
    }
    const data: unknown = await response.json();
    return isAuthUser(data) ? data : null;
  } catch {
    return null;
  }
});

/** Interrompe a renderização admin e volta para a home quando a sessão não é ADMIN. */
export async function requireAdmin(): Promise<AuthUser> {
  const user = await getServerAuthUser();
  if (user?.role !== "ADMIN") {
    redirect("/");
  }
  return user;
}
