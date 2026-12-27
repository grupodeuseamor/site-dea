"use server";

import { revalidateTag } from "next/cache";
import type { ApiRequestOptions, ApiResult } from "@/lib/api/client";
import { authorizedRequest } from "@/lib/api/session";
import type { AdminOrder, OrderStatus } from "@/types/order";
import type {
  AdminProduct,
  AdminStoreSettings,
  AdminTag,
  CreateProductPayload,
  CreateTagPayload,
  SaveProductPayload,
  UpdateStoreSettingsPayload,
  UpdateTagPayload,
} from "@/types/product";

type CatalogTag = "products" | "tags" | "store-settings";

const PRODUCT_CACHE: readonly CatalogTag[] = ["products", "store-settings"];
const TAG_CACHE: readonly CatalogTag[] = ["tags", "products"];

/** Executa uma mutação administrativa e, se der certo, invalida o cache do catálogo afetado. */
async function mutate<T>(
  path: string,
  options: ApiRequestOptions,
  cacheTags: readonly CatalogTag[],
): Promise<ApiResult<T>> {
  const result = await authorizedRequest<T>(path, options);
  if (result.ok) {
    for (const tag of cacheTags) {
      revalidateTag(tag, "max");
    }
  }
  return result;
}

function productPath(id: string): string {
  return `/admin/products/${encodeURIComponent(id)}`;
}

function tagPath(id: string): string {
  return `/admin/tags/${encodeURIComponent(id)}`;
}

export async function createProductAction(
  payload: CreateProductPayload,
): Promise<ApiResult<AdminProduct>> {
  return mutate("/admin/products", { method: "POST", body: payload }, PRODUCT_CACHE);
}

export async function saveProductAction(
  id: string,
  payload: SaveProductPayload,
): Promise<ApiResult<AdminProduct>> {
  return mutate(productPath(id), { method: "PUT", body: payload }, PRODUCT_CACHE);
}

export async function deleteProductAction(id: string): Promise<ApiResult<AdminProduct>> {
  return mutate(productPath(id), { method: "DELETE" }, PRODUCT_CACHE);
}

export async function discardUploadedImagesAction(
  urls: string[],
): Promise<ApiResult<{ deleted: string[]; skipped: string[] }>> {
  if (urls.length === 0) {
    return { ok: true, data: { deleted: [], skipped: [] } };
  }
  return authorizedRequest("/admin/uploads/images/cleanup", {
    method: "POST",
    body: { urls: [...new Set(urls)] },
  });
}

export async function createTagAction(payload: CreateTagPayload): Promise<ApiResult<AdminTag>> {
  return mutate("/admin/tags", { method: "POST", body: payload }, TAG_CACHE);
}

export async function updateTagAction(
  id: string,
  payload: UpdateTagPayload,
): Promise<ApiResult<AdminTag>> {
  return mutate(tagPath(id), { method: "PATCH", body: payload }, TAG_CACHE);
}

export async function deleteTagAction(id: string): Promise<ApiResult<AdminTag>> {
  return mutate(tagPath(id), { method: "DELETE" }, TAG_CACHE);
}

export async function updateStoreSettingsAction(
  payload: UpdateStoreSettingsPayload,
): Promise<ApiResult<AdminStoreSettings>> {
  return mutate("/admin/store-settings", { method: "PUT", body: payload }, ["store-settings"]);
}

function orderPath(id: string): string {
  return `/admin/orders/${encodeURIComponent(id)}`;
}

export async function advanceOrderAction(
  id: string,
  expectedStatus: OrderStatus,
): Promise<ApiResult<AdminOrder>> {
  return mutate(`${orderPath(id)}/advance`, { method: "POST", body: { expectedStatus } }, []);
}

export async function cancelOrderAction(
  id: string,
  payload: { expectedStatus: OrderStatus; reason: string; refundedAt?: string },
): Promise<ApiResult<AdminOrder>> {
  return mutate(`${orderPath(id)}/cancel`, { method: "POST", body: payload }, PRODUCT_CACHE);
}
