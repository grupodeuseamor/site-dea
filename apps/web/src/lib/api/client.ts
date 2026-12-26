import { isRecord } from "../is-record.ts";
import { readProblemDetails } from "../problem-details.ts";

export type ApiErrorKind =
  | "not_found"
  | "bad_request"
  | "conflict"
  | "unavailable"
  | "invalid_response";

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  kind: ApiErrorKind;
  status?: number;
  message: string;
  errors?: string[];
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

const DEFAULT_TIMEOUT_MS = 5000;
const DEV_DEFAULT_API_URL = "http://localhost:3001/api/v1";

/**
 * Normaliza a URL base versionada da API (server-only).
 * Em `development`, assume `http://localhost:3001/api/v1` quando `API_URL` não está definida.
 */
export function getApiBaseUrl(
  raw: string | undefined = process.env.API_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string | null {
  const value = raw?.trim();
  if (value) {
    return value.replace(/\/+$/, "");
  }
  if (nodeEnv === "development") {
    return DEV_DEFAULT_API_URL;
  }
  return null;
}

/** Constrói uma query string ignorando valores `undefined`, `null` ou string vazia. */
export function buildQueryString(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

export interface ApiGetOptions {
  baseUrl?: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface ApiRequestOptions extends ApiGetOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  cache?: RequestCache;
  /** Header `Cookie` já montado (por exemplo `dea_access=...`). */
  cookie?: string;
}

const MISSING_BASE_URL: ApiFailure = {
  ok: false,
  kind: "unavailable",
  message: "API_URL não configurada no ambiente do servidor.",
};

const CONNECTION_FAILURE: ApiFailure = {
  ok: false,
  kind: "unavailable",
  message: "Não foi possível conectar ao servidor da loja.",
};

/** Resolve a URL base e o caminho, e aplica o `fetch` e o timeout configurados. */
function prepare(path: string, options: ApiGetOptions) {
  const baseUrl = options.baseUrl === undefined ? getApiBaseUrl() : options.baseUrl;
  if (!baseUrl) {
    return null;
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return {
    normalizedPath,
    send: (init: RequestInit) =>
      fetchFn(`${baseUrl}${normalizedPath}`, { ...init, signal: AbortSignal.timeout(timeoutMs) }),
  };
}

async function readData<T>(response: Response): Promise<ApiResult<T>> {
  const data: unknown = await response.json();
  if (!isRecord(data)) {
    return {
      ok: false,
      kind: "invalid_response",
      status: response.status,
      message: "Resposta inesperada do servidor.",
    };
  }
  return { ok: true, data: data as T };
}

/**
 * Executa um GET na API NestJS retornando `ApiResult<T>` serializável
 * (compatível com fronteiras de `'use cache'` no Next.js 16).
 */
export async function apiGet<T>(path: string, options: ApiGetOptions = {}): Promise<ApiResult<T>> {
  const request = prepare(path, options);
  if (!request) {
    return MISSING_BASE_URL;
  }
  const { normalizedPath, send } = request;

  try {
    const response = await send({ method: "GET", headers: { Accept: "application/json" } });

    if (response.status === 404) {
      return { ok: false, kind: "not_found", status: 404, message: "Recurso não encontrado." };
    }

    if (!response.ok) {
      console.error(`[api] GET ${normalizedPath} respondeu ${response.status}`);
      return {
        ok: false,
        kind: "unavailable",
        status: response.status,
        message: "A loja está temporariamente indisponível.",
      };
    }

    const result = await readData<T>(response);
    if (!result.ok) {
      console.error(`[api] GET ${normalizedPath} retornou payload JSON inválido`);
    }
    return result;
  } catch (error) {
    console.error(`[api] Falha ao consultar GET ${normalizedPath}:`, error);
    return CONNECTION_FAILURE;
  }
}

function failureFor(status: number): { kind: ApiErrorKind; message: string } {
  if (status === 404) {
    return { kind: "not_found", message: "Recurso não encontrado." };
  }
  if (status === 409) {
    return { kind: "conflict", message: "Já existe um registro com esses dados." };
  }
  if (status >= 400 && status < 500) {
    return {
      kind: "bad_request",
      message: "Dados inválidos. Confira os campos e tente novamente.",
    };
  }
  return { kind: "unavailable", message: "Serviço temporariamente indisponível." };
}

/**
 * Executa requisições HTTP (usado pela área administrativa) sem cache,
 * preservando mensagens RFC 9457 (`detail` e `errors`) da API.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  const request = prepare(path, options);
  if (!request) {
    return MISSING_BASE_URL;
  }
  const { normalizedPath, send } = request;
  const method = options.method ?? "GET";

  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }
  let serializedBody: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    serializedBody = JSON.stringify(options.body);
  }

  try {
    const response = await send({
      method,
      headers,
      body: serializedBody,
      cache: options.cache ?? "no-store",
    });

    if (!response.ok) {
      const problem = await readProblemDetails(response);
      const failure = failureFor(response.status);
      if (failure.kind === "unavailable") {
        console.error(`[api] ${method} ${normalizedPath} respondeu ${response.status}`);
      }
      return {
        ok: false,
        kind: failure.kind,
        status: response.status,
        message: problem.detail ?? failure.message,
        errors: problem.errors,
      };
    }

    if (response.status === 204) {
      return { ok: true, data: undefined as T };
    }

    return await readData<T>(response);
  } catch (error) {
    console.error(`[api] Falha ao executar ${method} ${normalizedPath}:`, error);
    return CONNECTION_FAILURE;
  }
}
