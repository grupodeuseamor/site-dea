import { isRecord } from "./is-record.ts";

export interface ProblemDetails {
  detail?: string;
  errors?: string[];
}

/** Lê `detail` e `errors` de uma resposta RFC 9457; corpo inválido vira objeto vazio. */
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
