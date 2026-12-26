import { parseBRLToCents } from "@/lib/money";
import { type DraftImage, MAX_PRODUCT_IMAGES } from "./image-drafts";

interface ProductFields {
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  active: boolean;
  internalNote: string;
}

/** Valida o que o navegador não valida sozinho antes de enviar as imagens. */
export function validateProductForm(input: {
  priceInput: string;
  sizeCount: number;
  images: DraftImage[];
}): { ok: true; priceCents: number } | { ok: false; message: string } {
  const priceCents = parseBRLToCents(input.priceInput);
  if (priceCents === null) {
    return { ok: false, message: "Informe um preço válido (ex.: 65,00)." };
  }
  if (input.sizeCount === 0) {
    return { ok: false, message: "Adicione ao menos um tamanho." };
  }
  const excess = input.images.length - MAX_PRODUCT_IMAGES;
  if (excess > 0) {
    return {
      ok: false,
      message: `Um produto pode ter no máximo ${MAX_PRODUCT_IMAGES} imagens. Remova ${excess} imagem(ns) antes de salvar.`,
    };
  }
  if (input.images.some((image) => image.alt.trim().length < 2)) {
    return {
      ok: false,
      message: "Preencha o texto alternativo (mín. 2 caracteres) de todas as imagens.",
    };
  }
  return { ok: true, priceCents };
}

/** Campos comuns aos payloads de criação e de salvamento do produto. */
export function toProductPayloadFields(fields: ProductFields) {
  const slug = fields.slug.trim();
  return {
    name: fields.name.trim(),
    ...(slug ? { slug } : {}),
    description: fields.description.trim(),
    priceCents: fields.priceCents,
    active: fields.active,
    internalNote: fields.internalNote.trim() || null,
  };
}

/** Marca ou desmarca um item em uma lista de IDs selecionados. */
export function toggleId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id];
}
