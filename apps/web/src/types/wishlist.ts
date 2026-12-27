import type { ProductSizeType } from "./product";

export interface WishlistItem {
  productSizeId: string;
  slug: string;
  name: string;
  size: ProductSizeType;
  priceCents: number;
  image: string;
  imageAlt: string;
  quantity: number;
  /** `true` quando o tamanho voltou ao estoque. */
  available: boolean;
  createdAt: string;
}

export interface WishlistPerson {
  userId: string;
  name: string;
  phone: string | null;
  emails: string[];
  quantity: number;
  createdAt: string;
}

export interface WishlistDemandProduct {
  productId: string;
  name: string;
  image: string;
  imageAlt: string;
  /** `false` quando o produto está oculto na loja. */
  active: boolean;
  totalQuantity: number;
  totalPeople: number;
  sizes: Array<{
    productSizeId: string;
    size: ProductSizeType;
    quantity: number;
    people: WishlistPerson[];
  }>;
}

export interface WishlistDemand {
  products: WishlistDemandProduct[];
}
