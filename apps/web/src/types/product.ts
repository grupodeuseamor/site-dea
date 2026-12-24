export type ProductSizeType = "PP" | "P" | "M" | "G" | "GG" | "UNICO";

export const PRODUCT_SIZE_TYPES: readonly ProductSizeType[] = ["PP", "P", "M", "G", "GG", "UNICO"];

export interface ProductSize {
  id: string;
  size: ProductSizeType;
  stockQuantity: number;
  available: boolean;
}

export interface ProductImage {
  id: string;
  /** Caminho local (`/images/...`) ou URL completa (`https://...`). */
  url: string;
  alt: string;
  position: number;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  /** Preço em centavos (ex.: 6500 = R$ 65,00). */
  priceCents: number;
  sizes: ProductSize[];
  images: ProductImage[];
  tags: Tag[];
}

export interface FeaturedImage {
  url: string;
  alt: string;
}

export interface StoreSettings {
  featuredProduct: Product | null;
  featuredImage: FeaturedImage | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export type ProductSortBy = "name" | "priceCents" | "createdAt";
export type SortDir = "asc" | "desc";

export interface ListProductsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  /** Slugs de tags/categorias (combinação por OR dentro do filtro). */
  tags?: string[];
  /** Tamanhos (combinação por OR dentro do filtro). */
  sizes?: ProductSizeType[];
  minPriceCents?: number;
  maxPriceCents?: number;
  inStock?: boolean;
  sortBy?: ProductSortBy;
  sortDir?: SortDir;
}

/* -------------------------------------------------------------------------- */
/* Tipos Administrativos (/api/v1/admin/*)                                    */
/* -------------------------------------------------------------------------- */

export interface AdminProductSize extends ProductSize {
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AdminProductImage extends ProductImage {
  createdAt: string;
  updatedAt: string;
}

export interface AdminTag extends Tag {
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  active: boolean;
  internalNote: string | null;
  sizes: AdminProductSize[];
  images: AdminProductImage[];
  tags: AdminTag[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AdminStoreSettings {
  featuredProductId: string | null;
  featuredImageUrl: string | null;
  featuredImageAlt: string | null;
  updatedAt: string | null;
}

export interface UploadedImage {
  key: string;
  url: string;
  contentType: string;
  sizeBytes: number;
}

export interface ListAdminProductsParams extends ListProductsParams {
  active?: boolean;
  includeDeleted?: boolean;
}

export interface ListAdminTagsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  active?: boolean;
  includeDeleted?: boolean;
}

export interface CreateProductSizePayload {
  size: ProductSizeType;
  stockQuantity: number;
  active: boolean;
}

export interface UpdateProductSizePayload {
  stockQuantity?: number;
  active?: boolean;
}

export interface CreateProductImagePayload {
  url: string;
  alt: string;
  position?: number;
}

export interface UpdateProductImagePayload {
  url?: string;
  alt?: string;
}

export interface CreateProductPayload {
  name: string;
  slug?: string;
  description: string;
  priceCents: number;
  active: boolean;
  internalNote?: string | null;
  sizes: CreateProductSizePayload[];
  images?: Array<{ url: string; alt: string }>;
  tagIds?: string[];
}

export interface UpdateProductPayload {
  name?: string;
  slug?: string;
  description?: string;
  priceCents?: number;
  active?: boolean;
  internalNote?: string | null;
  tagIds?: string[];
}

export type SaveProductImagePayload =
  | { kind: "existing"; id: string; alt: string }
  | { kind: "new"; url: string; alt: string };

export interface SaveProductPayload {
  name: string;
  slug?: string;
  description: string;
  priceCents: number;
  active: boolean;
  internalNote?: string | null;
  sizes: CreateProductSizePayload[];
  images: SaveProductImagePayload[];
  tagIds: string[];
}

export interface CreateTagPayload {
  name: string;
  slug?: string;
  active: boolean;
}

export interface UpdateTagPayload {
  name?: string;
  slug?: string;
  active?: boolean;
}

export interface UpdateStoreSettingsPayload {
  featuredProductId: string | null;
  featuredImageUrl: string | null;
  featuredImageAlt: string | null;
}
