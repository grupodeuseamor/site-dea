/**
 * Converte texto de moeda brasileira (ex.: "65", "65,50", "R$ 1.234,90", "79.90")
 * em centavos inteiros. Retorna `null` quando inválido ou negativo.
 */
export function parseBRLToCents(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^R\$\s*/i, "")
    .replace(/\s+/g, "");
  if (!cleaned) return null;

  let normalized = cleaned;
  if (cleaned.includes(",")) {
    // Formato pt-BR: pontos são separadores de milhar, vírgula é decimal.
    normalized = cleaned.replaceAll(".", "").replace(",", ".");
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return Math.round(parsed * 100);
}

/** Formata centavos para valor inicial de input de preço (ex.: 6550 -> "65,50"). */
export function centsToBRLInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Gera slug compatível com o `slugSchema` do backend (minúsculas, números e hífens). */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}
