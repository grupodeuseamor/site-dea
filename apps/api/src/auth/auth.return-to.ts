/**
 * Sanitiza o caminho de retorno pós-login: aceita apenas rotas internas
 * (`/...`, nunca `//...` ou com esquema/host externo). Em qualquer caso
 * inválido retorna a home ("/").
 */
export function sanitizeReturnTo(value: unknown, webAppUrl: string): string {
  if (typeof value !== "string") {
    return "/";
  }

  const candidate = value.trim();
  if (
    candidate.length === 0 ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    // biome-ignore lint/suspicious/noControlCharactersInRegex: rejeita caracteres de controle no caminho.
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return "/";
  }

  try {
    const baseUrl = new URL(webAppUrl);
    const resolved = new URL(candidate, baseUrl);
    if (resolved.origin !== baseUrl.origin) {
      return "/";
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return "/";
  }
}
