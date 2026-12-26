import type { ListProductsParams, ProductSizeType, ProductSortBy, SortDir } from "@/types/product";
import { PRODUCT_SIZE_TYPES } from "../../types/product.ts";

export const DEFAULT_PAGE_SIZE = 12;

const VALID_SIZES = new Set<ProductSizeType>(PRODUCT_SIZE_TYPES);
const VALID_SORT_BY = new Set<ProductSortBy>(["name", "priceCents", "createdAt"]);
const VALID_SORT_DIR = new Set<SortDir>(["asc", "desc"]);
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Mesmo limite do campo `Int` (32 bits) do PostgreSQL usado em `price_cents`. */
export const MAX_PRICE_CENTS = 2_147_483_647;

/** Quantidade mínima de caracteres digitados para aplicar a busca. */
export const MIN_CATALOG_SEARCH_LENGTH = 3;

/**
 * Normaliza o texto digitado na busca: exige ao menos 3 caracteres (espaços contam)
 * e devolve o termo sem espaços nas pontas, ou `undefined` quando a busca não deve ser aplicada.
 */
export function normalizeCatalogSearchInput(value: string): string | undefined {
  if (value.length < MIN_CATALOG_SEARCH_LENGTH) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export type RawSearchParams = Record<string, string | string[] | undefined>;

export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function splitListValues(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  const entries = Array.isArray(value) ? value : [value];
  return entries.flatMap((entry) => entry.split(",")).map((entry) => entry.trim());
}

function mergeUnique<T>(...lists: Array<readonly T[] | undefined>): T[] | undefined {
  const merged = [...new Set(lists.flatMap((list) => list ?? []))];
  return merged.length > 0 ? merged : undefined;
}

function parseSlugList(value: string | string[] | undefined): string[] | undefined {
  const slugs: string[] = [];
  for (const item of splitListValues(value)) {
    if (item.length >= 2 && item.length <= 120 && SLUG_PATTERN.test(item)) {
      slugs.push(item);
    }
  }
  return mergeUnique(slugs);
}

function parseSizeList(value: string | string[] | undefined): ProductSizeType[] | undefined {
  const sizes: ProductSizeType[] = [];
  for (const item of splitListValues(value)) {
    if (VALID_SIZES.has(item as ProductSizeType)) {
      sizes.push(item as ProductSizeType);
    }
  }
  return mergeUnique(sizes);
}

function parsePriceCents(value: string | string[] | undefined): number | undefined {
  const raw = firstValue(value)?.trim();
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_PRICE_CENTS) return undefined;
  return parsed;
}

/** Valida e normaliza query params da URL para o contrato de `GET /api/v1/products`. */
export function parseCatalogSearchParams(
  raw: RawSearchParams,
  pageSize: number = DEFAULT_PAGE_SIZE,
): ListProductsParams {
  const rawPage = firstValue(raw.page);
  const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const rawSearch = firstValue(raw.search)?.trim();
  const search = rawSearch ? rawSearch.slice(0, 120) : undefined;

  // Aceita `tags`/`sizes` (lista) e os aliases legados `tag`/`size` (singular).
  const tags = mergeUnique(parseSlugList(raw.tags), parseSlugList(raw.tag));
  const sizes = mergeUnique(parseSizeList(raw.sizes), parseSizeList(raw.size));

  let minPriceCents = parsePriceCents(raw.minPriceCents);
  let maxPriceCents = parsePriceCents(raw.maxPriceCents);
  if (minPriceCents !== undefined && maxPriceCents !== undefined && minPriceCents > maxPriceCents) {
    minPriceCents = undefined;
    maxPriceCents = undefined;
  }

  const rawInStock = firstValue(raw.inStock);
  const inStock = rawInStock === "true" ? true : undefined;

  const rawSortBy = firstValue(raw.sortBy);
  const sortBy =
    rawSortBy && VALID_SORT_BY.has(rawSortBy as ProductSortBy)
      ? (rawSortBy as ProductSortBy)
      : "name";

  const rawSortDir = firstValue(raw.sortDir);
  const sortDir =
    rawSortDir && VALID_SORT_DIR.has(rawSortDir as SortDir) ? (rawSortDir as SortDir) : "asc";

  return {
    page,
    pageSize,
    ...(search ? { search } : {}),
    ...(tags ? { tags } : {}),
    ...(sizes ? { sizes } : {}),
    ...(minPriceCents !== undefined ? { minPriceCents } : {}),
    ...(maxPriceCents !== undefined ? { maxPriceCents } : {}),
    ...(inStock ? { inStock } : {}),
    sortBy,
    sortDir,
  };
}

/** Indica se há algum filtro ativo além da paginação e ordenação padrão. */
export function hasActiveCatalogFilters(params: ListProductsParams): boolean {
  return Boolean(
    params.search ||
      params.tags?.length ||
      params.sizes?.length ||
      params.minPriceCents !== undefined ||
      params.maxPriceCents !== undefined ||
      params.inStock,
  );
}

/** Conta os filtros ativos (cada tag/tamanho conta individualmente) para o badge do botão mobile. */
export function countActiveCatalogFilters(params: ListProductsParams): number {
  let count = 0;
  if (params.search) count += 1;
  count += params.tags?.length ?? 0;
  count += params.sizes?.length ?? 0;
  if (params.minPriceCents !== undefined || params.maxPriceCents !== undefined) count += 1;
  if (params.inStock) count += 1;
  return count;
}

/** Monta a URL da vitrine (`/#produtos`) aplicando um patch parcial sobre os filtros atuais. */
export function buildCatalogHref(
  current: ListProductsParams,
  patch: Partial<ListProductsParams>,
): string {
  const next: ListProductsParams = { ...current, ...patch };
  const query = new URLSearchParams();

  if (next.search) query.set("search", next.search);
  if (next.tags?.length) query.set("tags", next.tags.join(","));
  if (next.sizes?.length) query.set("sizes", next.sizes.join(","));
  if (next.minPriceCents !== undefined) query.set("minPriceCents", String(next.minPriceCents));
  if (next.maxPriceCents !== undefined) query.set("maxPriceCents", String(next.maxPriceCents));
  if (next.inStock) query.set("inStock", "true");

  const sortBy = next.sortBy ?? "name";
  const sortDir = next.sortDir ?? "asc";
  if (sortBy !== "name" || sortDir !== "asc") {
    query.set("sortBy", sortBy);
    query.set("sortDir", sortDir);
  }

  if (next.page && next.page > 1) {
    query.set("page", String(next.page));
  }

  const encoded = query.toString();
  return encoded ? `/?${encoded}#produtos` : "/#produtos";
}
