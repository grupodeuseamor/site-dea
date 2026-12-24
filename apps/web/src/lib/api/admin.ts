import { connection } from "next/server";
import { type ApiResult, apiRequest, buildQueryString } from "@/lib/api/client";
import type {
  AdminProduct,
  AdminStoreSettings,
  AdminTag,
  ListAdminProductsParams,
  ListAdminTagsParams,
  PaginatedResponse,
} from "@/types/product";

export async function listAdminProducts(
  params: ListAdminProductsParams = {},
): Promise<ApiResult<PaginatedResponse<AdminProduct>>> {
  await connection();
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    tags: params.tags?.join(","),
    sizes: params.sizes?.join(","),
    minPriceCents: params.minPriceCents,
    maxPriceCents: params.maxPriceCents,
    inStock: params.inStock,
    active: params.active,
    includeDeleted: params.includeDeleted,
    sortBy: params.sortBy,
    sortDir: params.sortDir,
  });

  return apiRequest<PaginatedResponse<AdminProduct>>(`/admin/products${query}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function getAdminProductById(id: string): Promise<ApiResult<AdminProduct>> {
  await connection();
  return apiRequest<AdminProduct>(`/admin/products/${encodeURIComponent(id)}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function listAdminTags(
  params: ListAdminTagsParams = {},
): Promise<ApiResult<PaginatedResponse<AdminTag>>> {
  await connection();
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize ?? 50,
    search: params.search,
    active: params.active,
    includeDeleted: params.includeDeleted,
  });

  return apiRequest<PaginatedResponse<AdminTag>>(`/admin/tags${query}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function getAdminStoreSettings(): Promise<ApiResult<AdminStoreSettings>> {
  await connection();
  return apiRequest<AdminStoreSettings>("/admin/store-settings", {
    method: "GET",
    cache: "no-store",
  });
}
