const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Converte centavos (inteiro) em texto de moeda brasileira.
 * @param cents valor em centavos, ex.: 6500
 * @returns ex.: "R$ 65,00" (com espaço não separável do Intl)
 */
export function formatCentsToBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** Rótulo visível para o enum de tamanho (UNICO → "Único"). */
export function formatSizeLabel(size: string): string {
  return size === "UNICO" ? "Único" : size;
}

/** Corta o texto em `max` caracteres, terminando com "...". */
export function truncateText(text: string, max = 50): string {
  return text.length > max ? `${text.slice(0, max).trimEnd()}...` : text;
}
