import type { ListProductsParams, ProductSizeType, ProductSortBy, SortDir } from "@/types/product";

export const DEFAULT_PAGE_SIZE = 12;

const VALID_SIZES = new Set<ProductSizeType>(["PP", "P", "M", "G", "GG", "UNICO"]);
const VALID_SORT_BY = new Set<ProductSortBy>(["name", "priceCents", "createdAt"]);
const VALID_SORT_DIR = new Set<SortDir>(["asc", "desc"]);
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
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

  const rawTag = firstValue(raw.tag)?.trim();
  const tag = rawTag && rawTag.length >= 2 && SLUG_PATTERN.test(rawTag) ? rawTag : undefined;

  const rawSize = firstValue(raw.size)?.trim();
  const size =
    rawSize && VALID_SIZES.has(rawSize as ProductSizeType)
      ? (rawSize as ProductSizeType)
      : undefined;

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
    ...(tag ? { tag } : {}),
    ...(size ? { size } : {}),
    ...(inStock ? { inStock } : {}),
    sortBy,
    sortDir,
  };
}

/** Indica se há algum filtro ativo além da paginação e ordenação padrão. */
export function hasActiveCatalogFilters(params: ListProductsParams): boolean {
  return Boolean(params.search || params.tag || params.size || params.inStock);
}

/** Monta a URL da vitrine (`/#produtos`) aplicando um patch parcial sobre os filtros atuais. */
export function buildCatalogHref(
  current: ListProductsParams,
  patch: Partial<ListProductsParams>,
): string {
  const next: ListProductsParams = { ...current, ...patch };
  const query = new URLSearchParams();

  if (next.search) query.set("search", next.search);
  if (next.tag) query.set("tag", next.tag);
  if (next.size) query.set("size", next.size);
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
