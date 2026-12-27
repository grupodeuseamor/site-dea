import { getPublicApiBaseUrl } from "@/lib/auth";

let refreshInFlight: Promise<boolean> | null = null;

/** Renova a sessão; chamadas simultâneas compartilham a mesma requisição. */
export function refreshSession(baseUrl: string): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

/**
 * `fetch` do navegador com o cookie de sessão. Em 401, renova a sessão e tenta mais uma vez.
 * Lança erro quando a API pública não está configurada ou a rede falha.
 */
export async function authFetch(
  path: string,
  options: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<Response> {
  const baseUrl = getPublicApiBaseUrl();
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL não configurada.");
  }

  const send = () =>
    fetch(`${baseUrl}/api/v1${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      cache: "no-store",
      ...(options.body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(options.body),
          }),
    });

  const response = await send();
  if (response.status !== 401 || !(await refreshSession(baseUrl))) {
    return response;
  }
  return send();
}
