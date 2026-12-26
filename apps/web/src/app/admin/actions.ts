"use server";

import { revalidateTag } from "next/cache";
import { type ApiRequestOptions, type ApiResult, apiRequest } from "@/lib/api/client";
import { accessCookieHeader } from "@/lib/api/session";
import type {
  AdminProduct,
  AdminProductImage,
  AdminProductSize,
  AdminStoreSettings,
  AdminTag,
  CreateProductImagePayload,
  CreateProductPayload,
  CreateProductSizePayload,
  CreateTagPayload,
  SaveProductPayload,
  UpdateProductImagePayload,
  UpdateProductPayload,
  UpdateProductSizePayload,
  UpdateStoreSettingsPayload,
  UpdateTagPayload,
} from "@/types/product";

function invalidateCatalog(tags: readonly ("products" | "tags" | "store-settings")[]) {
  for (const tag of tags) {
    revalidateTag(tag, "max");
  }
}

async function adminRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  return apiRequest<T>(path, {
    ...options,
    cookie: await accessCookieHeader(),
  });
}

export async function createProductAction(
  payload: CreateProductPayload,
): Promise<ApiResult<AdminProduct>> {
  const result = await adminRequest<AdminProduct>("/admin/products", {
    method: "POST",
    body: payload,
  });
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function updateProductAction(
  id: string,
  payload: UpdateProductPayload,
): Promise<ApiResult<AdminProduct>> {
  const result = await adminRequest<AdminProduct>(`/admin/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
  });
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function deleteProductAction(id: string): Promise<ApiResult<AdminProduct>> {
  const result = await adminRequest<AdminProduct>(`/admin/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function addProductSizeAction(
  productId: string,
  payload: CreateProductSizePayload,
): Promise<ApiResult<AdminProductSize>> {
  const result = await adminRequest<AdminProductSize>(
    `/admin/products/${encodeURIComponent(productId)}/sizes`,
    {
      method: "POST",
      body: payload,
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function updateProductSizeAction(
  productId: string,
  sizeId: string,
  payload: UpdateProductSizePayload,
): Promise<ApiResult<AdminProductSize>> {
  const result = await adminRequest<AdminProductSize>(
    `/admin/products/${encodeURIComponent(productId)}/sizes/${encodeURIComponent(sizeId)}`,
    {
      method: "PATCH",
      body: payload,
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function deleteProductSizeAction(
  productId: string,
  sizeId: string,
): Promise<ApiResult<AdminProductSize>> {
  const result = await adminRequest<AdminProductSize>(
    `/admin/products/${encodeURIComponent(productId)}/sizes/${encodeURIComponent(sizeId)}`,
    {
      method: "DELETE",
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function saveProductAction(
  id: string,
  payload: SaveProductPayload,
): Promise<ApiResult<AdminProduct>> {
  const result = await adminRequest<AdminProduct>(`/admin/products/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: payload,
  });
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function discardUploadedImagesAction(
  urls: string[],
): Promise<ApiResult<{ deleted: string[]; skipped: string[] }>> {
  if (urls.length === 0) {
    return { ok: true, data: { deleted: [], skipped: [] } };
  }
  return adminRequest<{ deleted: string[]; skipped: string[] }>("/admin/uploads/images/cleanup", {
    method: "POST",
    body: { urls: [...new Set(urls)] },
  });
}

export async function addProductImageAction(
  productId: string,
  payload: CreateProductImagePayload,
): Promise<ApiResult<AdminProductImage>> {
  const result = await adminRequest<AdminProductImage>(
    `/admin/products/${encodeURIComponent(productId)}/images`,
    {
      method: "POST",
      body: payload,
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function updateProductImageAction(
  productId: string,
  imageId: string,
  payload: UpdateProductImagePayload,
): Promise<ApiResult<AdminProductImage>> {
  const result = await adminRequest<AdminProductImage>(
    `/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
    {
      method: "PATCH",
      body: payload,
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function reorderProductImagesAction(
  productId: string,
  imageIds: string[],
): Promise<ApiResult<AdminProductImage[]>> {
  const result = await adminRequest<AdminProductImage[]>(
    `/admin/products/${encodeURIComponent(productId)}/images/reorder`,
    {
      method: "PUT",
      body: { imageIds },
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function deleteProductImageAction(
  productId: string,
  imageId: string,
): Promise<ApiResult<AdminProductImage>> {
  const result = await adminRequest<AdminProductImage>(
    `/admin/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(imageId)}`,
    {
      method: "DELETE",
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function replaceProductTagsAction(
  productId: string,
  tagIds: string[],
): Promise<ApiResult<AdminProduct>> {
  const result = await adminRequest<AdminProduct>(
    `/admin/products/${encodeURIComponent(productId)}/tags`,
    {
      method: "PUT",
      body: { tagIds },
    },
  );
  if (result.ok) {
    invalidateCatalog(["products", "store-settings"]);
  }
  return result;
}

export async function createTagAction(payload: CreateTagPayload): Promise<ApiResult<AdminTag>> {
  const result = await adminRequest<AdminTag>("/admin/tags", {
    method: "POST",
    body: payload,
  });
  if (result.ok) {
    invalidateCatalog(["tags", "products"]);
  }
  return result;
}

export async function updateTagAction(
  id: string,
  payload: UpdateTagPayload,
): Promise<ApiResult<AdminTag>> {
  const result = await adminRequest<AdminTag>(`/admin/tags/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
  });
  if (result.ok) {
    invalidateCatalog(["tags", "products"]);
  }
  return result;
}

export async function deleteTagAction(id: string): Promise<ApiResult<AdminTag>> {
  const result = await adminRequest<AdminTag>(`/admin/tags/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (result.ok) {
    invalidateCatalog(["tags", "products"]);
  }
  return result;
}

export async function updateStoreSettingsAction(
  payload: UpdateStoreSettingsPayload,
): Promise<ApiResult<AdminStoreSettings>> {
  const result = await adminRequest<AdminStoreSettings>("/admin/store-settings", {
    method: "PUT",
    body: payload,
  });
  if (result.ok) {
    invalidateCatalog(["store-settings"]);
  }
  return result;
}
