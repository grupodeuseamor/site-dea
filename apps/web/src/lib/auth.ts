export type AuthProviderId = "GOOGLE" | "MICROSOFT";
export type UserRole = "CUSTOMER" | "ADMIN";

export interface LinkedProvider {
  provider: AuthProviderId;
  email: string;
}

export interface UserAddress {
  postalCode: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
}

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  avatarUrl: string | null;
  phone: string | null;
  address: UserAddress | null;
  providers: LinkedProvider[];
}

export interface UpdateProfileInput {
  name: string;
  phone: string | null;
  address: UserAddress | null;
}

export interface ProblemDetails {
  detail?: string;
  errors?: string[];
}

export const PROVIDER_LABELS: Record<AuthProviderId, string> = {
  GOOGLE: "Google",
  MICROSOFT: "Microsoft",
};

export const BRAZILIAN_STATE_CODES = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  google_indisponivel:
    "O login com Google está indisponível no momento. Tente novamente mais tarde.",
  login_cancelado: "Login cancelado. Você pode tentar novamente quando quiser.",
  email_nao_verificado: "Sua conta do Google precisa ter um e-mail verificado para entrar.",
  conta_existente:
    "Já existe uma conta com este e-mail. Entre com o provedor usado anteriormente ou fale com a equipe.",
  sessao_invalida: "Sua tentativa de login expirou ou é inválida. Tente novamente.",
  erro_inesperado: "Não foi possível concluir o login. Tente novamente.",
};

const FALLBACK_AUTH_ERROR_MESSAGE = AUTH_ERROR_MESSAGES.erro_inesperado ?? "";

/** Retorna a URL base pública da API normalizada, ou null se não estiver configurada. */
export function getPublicApiBaseUrl(
  raw: string | undefined = process.env.NEXT_PUBLIC_API_URL,
): string | null {
  const value = raw?.trim();
  if (!value) {
    return null;
  }
  return value.replace(/\/+$/, "");
}

/** Aceita apenas caminhos internos; qualquer valor externo/inválido cai na home ("/"). */
export function sanitizeReturnTo(value: string | null | undefined): string {
  const candidate = value?.trim();
  if (
    !candidate?.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    // biome-ignore lint/suspicious/noControlCharactersInRegex: rejeita caracteres de controle no caminho.
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return "/";
  }

  try {
    const base = new URL("https://dea.local");
    const resolved = new URL(candidate, base);
    if (resolved.origin !== base.origin) {
      return "/";
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return "/";
  }
}

/** Monta a URL de início do login Google; retorna null quando a API pública não está configurada. */
export function buildLoginUrl(
  returnTo?: string | null,
  apiBaseUrl: string | null = getPublicApiBaseUrl(),
): string | null {
  const base = apiBaseUrl?.trim().replace(/\/+$/, "");
  if (!base) {
    return null;
  }

  try {
    const url = new URL(`${base}/api/v1/auth/google`);
    url.searchParams.set("returnTo", sanitizeReturnTo(returnTo));
    return url.toString();
  } catch {
    return null;
  }
}

/** Monta o link interno da página de login preservando a página de origem. */
export function buildLoginPageHref(returnTo?: string | null): string {
  return `/login?returnTo=${encodeURIComponent(sanitizeReturnTo(returnTo))}`;
}

export function getAuthErrorMessage(code: string | null | undefined): string | null {
  if (!code) {
    return null;
  }
  return AUTH_ERROR_MESSAGES[code] ?? FALLBACK_AUTH_ERROR_MESSAGE;
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Retorna o primeiro nome para exibição em espaços reduzidos, como o cabeçalho. */
export function getFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

/** Formata telefone brasileiro (DDD + 8 ou 9 dígitos) para exibição. */
export function formatPhone(value: string): string {
  const digits = digitsOnly(value).slice(0, 11);
  if (digits.length === 0) {
    return "";
  }
  if (digits.length <= 2) {
    return `(${digits}`;
  }
  const areaCode = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) {
    return `(${areaCode}) ${rest}`;
  }
  if (rest.length <= 8) {
    return `(${areaCode}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  }
  return `(${areaCode}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

/** Formata CEP brasileiro (8 dígitos) para exibição. */
export function formatPostalCode(value: string): string {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length <= 5) {
    return digits;
  }
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isUserAddress(value: unknown): value is UserAddress {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.postalCode === "string" &&
    typeof value.street === "string" &&
    typeof value.number === "string" &&
    (value.complement === null || typeof value.complement === "string") &&
    typeof value.neighborhood === "string" &&
    typeof value.city === "string" &&
    typeof value.state === "string"
  );
}

function isLinkedProvider(value: unknown): value is LinkedProvider {
  if (!isRecord(value)) {
    return false;
  }
  return (
    (value.provider === "GOOGLE" || value.provider === "MICROSOFT") &&
    typeof value.email === "string"
  );
}

export function isAuthUser(value: unknown): value is AuthUser {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.role === "CUSTOMER" || value.role === "ADMIN") &&
    typeof value.email === "string" &&
    (value.avatarUrl === null || typeof value.avatarUrl === "string") &&
    (value.phone === null || typeof value.phone === "string") &&
    (value.address === null || isUserAddress(value.address)) &&
    Array.isArray(value.providers) &&
    value.providers.every(isLinkedProvider)
  );
}

export async function readProblemDetails(response: Response): Promise<ProblemDetails> {
  try {
    const body: unknown = await response.json();
    if (!isRecord(body)) {
      return {};
    }
    return {
      detail: typeof body.detail === "string" ? body.detail : undefined,
      errors: Array.isArray(body.errors) ? body.errors.map(String) : undefined,
    };
  } catch {
    return {};
  }
}
