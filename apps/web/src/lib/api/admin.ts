import { connection } from "next/server";
import { type ApiRequestOptions, type ApiResult, buildQueryString } from "@/lib/api/client";
import { authorizedRequest, requireAdmin } from "@/lib/api/session";
import type { AdminOrder, OrderStatus } from "@/types/order";
import type {
  AdminProduct,
  AdminStoreSettings,
  AdminTag,
  ListAdminProductsParams,
  ListAdminTagsParams,
  PaginatedResponse,
} from "@/types/product";
import type { WishlistDemand } from "@/types/wishlist";

async function adminRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  await requireAdmin();
  return authorizedRequest<T>(path, options);
}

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
    active: params.active,
    includeDeleted: params.includeDeleted,
    sortBy: params.sortBy,
    sortDir: params.sortDir,
  });

  return adminRequest<PaginatedResponse<AdminProduct>>(`/admin/products${query}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function getAdminProductById(id: string): Promise<ApiResult<AdminProduct>> {
  await connection();
  return adminRequest<AdminProduct>(`/admin/products/${encodeURIComponent(id)}`, {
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

  return adminRequest<PaginatedResponse<AdminTag>>(`/admin/tags${query}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function getAdminStoreSettings(): Promise<ApiResult<AdminStoreSettings>> {
  await connection();
  return adminRequest<AdminStoreSettings>("/admin/store-settings", {
    method: "GET",
    cache: "no-store",
  });
}

export async function listAdminOrders(
  params: { page?: number; status?: OrderStatus; search?: string; number?: number } = {},
): Promise<ApiResult<PaginatedResponse<AdminOrder>>> {
  await connection();
  const query = buildQueryString({
    page: params.page,
    status: params.status,
    search: params.search,
    number: params.number,
  });
  return adminRequest<PaginatedResponse<AdminOrder>>(`/admin/orders${query}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function getAdminWishlistDemand(): Promise<ApiResult<WishlistDemand>> {
  await connection();
  return adminRequest<WishlistDemand>("/admin/wishlist");
}
