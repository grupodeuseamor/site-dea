import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { type ApiRequestOptions, type ApiResult, apiRequest } from "@/lib/api/client";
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

/** `apiRequest` com o cookie de sessão da requisição atual. */
export async function authorizedRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  return apiRequest<T>(path, { ...options, cookie: await accessCookieHeader() });
}

/**
 * Usuário da sessão atual, deduplicado no mesmo request.
 * `null` cobre cookie ausente, sessão inválida e falha ao falar com a API.
 */
export const getServerAuthUser = cache(async (): Promise<AuthUser | null> => {
  const cookie = await accessCookieHeader();
  if (!cookie) {
    return null;
  }

  const result = await apiRequest<unknown>("/auth/me", { cookie });
  return result.ok && isAuthUser(result.data) ? result.data : null;
});

/** Interrompe a renderização admin e volta para a home quando a sessão não é ADMIN. */
export async function requireAdmin(): Promise<AuthUser> {
  const user = await getServerAuthUser();
  if (user?.role !== "ADMIN") {
    redirect("/");
  }
  return user;
}
