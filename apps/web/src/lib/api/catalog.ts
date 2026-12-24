import { cacheLife, cacheTag } from "next/cache";
import { type ApiResult, apiGet, buildQueryString } from "@/lib/api/client";
import type {
  ListProductsParams,
  PaginatedResponse,
  Product,
  StoreSettings,
  Tag,
} from "@/types/product";

/**
 * Perfil curto para erros transitórios (ex.: API offline durante o build no CI):
 * `revalidate: 0` e `expire < 5min` excluem o resultado do prerender estático e
 * impedem que a resposta de erro fique cacheada quando a API voltar.
 */
const TRANSIENT_ERROR_CACHE_LIFE = {
  stale: 0,
  revalidate: 0,
  expire: 1,
} as const;

export async function listProducts(
  params: ListProductsParams = {},
): Promise<ApiResult<PaginatedResponse<Product>>> {
  "use cache";
  cacheTag("products");

  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    tags: params.tags?.join(","),
    sizes: params.sizes?.join(","),
    minPriceCents: params.minPriceCents,
    maxPriceCents: params.maxPriceCents,
    inStock: params.inStock,
    sortBy: params.sortBy,
    sortDir: params.sortDir,
  });

  const result = await apiGet<PaginatedResponse<Product>>(`/products${query}`);
  if (!result.ok) {
    cacheLife(TRANSIENT_ERROR_CACHE_LIFE);
    return result;
  }

  cacheLife("minutes");
  return result;
}

export async function getProductBySlug(slug: string): Promise<ApiResult<Product>> {
  "use cache";
  cacheTag("products", `product:${slug}`);

  const result = await apiGet<Product>(`/products/${encodeURIComponent(slug)}`);
  if (!result.ok) {
    if (result.kind === "not_found") {
      cacheLife("minutes");
    } else {
      cacheLife(TRANSIENT_ERROR_CACHE_LIFE);
    }
    return result;
  }

  cacheLife("minutes");
  return result;
}

export async function getStoreSettings(): Promise<ApiResult<StoreSettings>> {
  "use cache";
  cacheTag("store-settings");

  const result = await apiGet<StoreSettings>("/store-settings");
  if (!result.ok) {
    cacheLife(TRANSIENT_ERROR_CACHE_LIFE);
    return result;
  }

  cacheLife("minutes");
  return result;
}

export async function listTags(pageSize = 50): Promise<ApiResult<PaginatedResponse<Tag>>> {
  "use cache";
  cacheTag("tags");

  const query = buildQueryString({ page: 1, pageSize });
  const result = await apiGet<PaginatedResponse<Tag>>(`/tags${query}`);
  if (!result.ok) {
    cacheLife(TRANSIENT_ERROR_CACHE_LIFE);
    return result;
  }

  cacheLife("minutes");
  return result;
}
