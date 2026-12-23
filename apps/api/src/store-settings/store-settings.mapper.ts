import type { Prisma } from "../generated/prisma/client.js";
import {
  isSizeAvailable,
  PRODUCT_RELATIONS_INCLUDE,
  toPublicProductResponse,
} from "../products/products.mapper.js";
import type {
  AdminStoreSettingsResponse,
  PublicStoreSettingsResponse,
} from "./store-settings.schema.js";

export const STORE_SETTINGS_INCLUDE = {
  featuredProduct: {
    include: PRODUCT_RELATIONS_INCLUDE,
  },
} satisfies Prisma.StoreSettingsInclude;

export type StoreSettingsWithProduct = Prisma.StoreSettingsGetPayload<{
  include: typeof STORE_SETTINGS_INCLUDE;
}>;

export function toAdminStoreSettingsResponse(
  settings: StoreSettingsWithProduct | null,
): AdminStoreSettingsResponse {
  if (!settings) {
    return {
      featuredProductId: null,
      featuredImageUrl: null,
      featuredImageAlt: null,
      updatedAt: null,
    };
  }

  return {
    featuredProductId: settings.featuredProductId,
    featuredImageUrl: settings.featuredImageUrl,
    featuredImageAlt: settings.featuredImageAlt,
    updatedAt: settings.updatedAt.toISOString(),
  };
}

export function toPublicStoreSettingsResponse(
  settings: StoreSettingsWithProduct | null,
): PublicStoreSettingsResponse {
  const product = settings?.featuredProduct;
  const isEligible =
    product !== null &&
    product !== undefined &&
    product.deletedAt === null &&
    product.active &&
    product.sizes.some((size) => isSizeAvailable(size));

  if (!settings || !product || !isEligible) {
    return {
      featuredProduct: null,
      featuredImage: null,
    };
  }

  const publicProduct = toPublicProductResponse(product);
  const coverImage = publicProduct.images[0] ?? null;

  const featuredImage = settings.featuredImageUrl
    ? {
        url: settings.featuredImageUrl,
        alt: settings.featuredImageAlt ?? publicProduct.name,
      }
    : coverImage
      ? {
          url: coverImage.url,
          alt: coverImage.alt,
        }
      : null;

  return {
    featuredProduct: publicProduct,
    featuredImage,
  };
}
