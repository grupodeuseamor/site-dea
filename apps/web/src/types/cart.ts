import type { ProductSizeType } from "@/types/product";

export interface CartItem {
  /** Chave única do item: `productSizeId` (único por produto + tamanho). */
  key: string;
  productId: string;
  productSizeId: string;
  slug: string;
  name: string;
  size: ProductSizeType;
  /** Preço unitário em centavos. */
  priceCents: number;
  /** Estoque conhecido ao adicionar/atualizar (teto da quantidade no carrinho). */
  stockQuantity: number;
  image: string;
  imageAlt: string;
  quantity: number;
}
