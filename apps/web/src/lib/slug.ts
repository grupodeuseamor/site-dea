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
