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
  tag?: string;
  size?: ProductSizeType;
  inStock?: boolean;
  sortBy?: ProductSortBy;
  sortDir?: SortDir;
}
