import { ConflictException, Injectable } from "@nestjs/common";
import { type CartProductSize, CartRepository, type CartRow } from "./cart.repository.js";
import {
  type CartItemResponse,
  type CartResponse,
  MAX_CART_LINES,
  MAX_CART_QUANTITY,
  type MergeCartInput,
  type MergedCartResponse,
} from "./cart.schema.js";

function isAvailable(size: CartProductSize): boolean {
  const { product } = size;
  return (
    size.stockQuantity > 0 && size.active && !size.deletedAt && product.active && !product.deletedAt
  );
}

function labelOf(size: CartProductSize): string {
  return size.size === "UNICO" ? `“${size.product.name}”` : `“${size.product.name}” (${size.size})`;
}

const ceiling = (size: CartProductSize, quantity: number) =>
  Math.min(quantity, size.stockQuantity, MAX_CART_QUANTITY);

function toResponse({ productSize, quantity }: CartRow): CartItemResponse {
  const { product } = productSize;
  return {
    productId: product.id,
    productSizeId: productSize.id,
    slug: product.slug,
    name: product.name,
    size: productSize.size,
    priceCents: product.priceCents,
    stockQuantity: productSize.stockQuantity,
    image: product.images[0]?.url ?? "",
    imageAlt: product.images[0]?.alt ?? product.name,
    quantity,
  };
}

@Injectable()
export class CartService {
  constructor(private readonly repository: CartRepository) {}

  /** Devolve o carrinho já ajustado ao que ainda pode ser comprado. */
  async get(userId: string): Promise<CartResponse> {
    const rows = await this.repository.findByUser(userId);
    const notices: string[] = [];
    const gone: string[] = [];
    const items: CartItemResponse[] = [];

    for (const row of rows) {
      const size = row.productSize;
      if (!isAvailable(size)) {
        gone.push(size.id);
        notices.push(`${labelOf(size)} saiu do carrinho: não está mais disponível.`);
        continue;
      }
      const quantity = ceiling(size, row.quantity);
      if (quantity !== row.quantity) {
        await this.repository.save(userId, size.id, quantity);
        notices.push(
          `${labelOf(size)}: quantidade ajustada para ${quantity}, o que há em estoque.`,
        );
      }
      items.push(toResponse({ ...row, quantity }));
    }

    if (gone.length > 0) await this.repository.remove(userId, gone);
    return { items, notices };
  }

  async setItem(userId: string, productSizeId: string, quantity: number): Promise<CartResponse> {
    const [size] = await this.repository.findProductSizes([productSizeId]);
    if (!size || !isAvailable(size)) {
      throw new ConflictException("Este item não está mais disponível.");
    }
    const rows = await this.repository.findByUser(userId);
    const isNew = !rows.some((row) => row.productSizeId === productSizeId);
    if (isNew && rows.length >= MAX_CART_LINES) {
      throw new ConflictException(`O carrinho aceita até ${MAX_CART_LINES} itens diferentes.`);
    }
    await this.repository.save(userId, productSizeId, ceiling(size, quantity));
    return this.get(userId);
  }

  async removeItem(userId: string, productSizeId: string): Promise<CartResponse> {
    await this.repository.remove(userId, [productSizeId]);
    return this.get(userId);
  }

  async clear(userId: string): Promise<CartResponse> {
    await this.repository.remove(userId);
    return { items: [], notices: [] };
  }

  /**
   * Junta o carrinho do navegador ao da conta. Item repetido fica com a maior quantidade,
   * então repetir o envio não duplica nada.
   */
  async merge(userId: string, input: MergeCartInput): Promise<MergedCartResponse> {
    const rows = await this.repository.findByUser(userId);
    const quantities = new Map(rows.map((row) => [row.productSizeId, row.quantity]));
    const sizes = new Map(
      (await this.repository.findProductSizes(input.items.map((item) => item.productSizeId))).map(
        (size) => [size.id, size],
      ),
    );
    const notices: string[] = [];

    for (const item of input.items) {
      const size = sizes.get(item.productSizeId);
      if (!size || !isAvailable(size)) {
        // O que já estava na conta é avisado e removido por `get`.
        if (!quantities.has(item.productSizeId)) {
          const label = size ? labelOf(size) : "Um item";
          notices.push(`${label} não foi adicionado: não está mais disponível.`);
        }
        continue;
      }
      const current = quantities.get(size.id);
      if (current === undefined && quantities.size >= MAX_CART_LINES) {
        notices.push(`${labelOf(size)} não coube no carrinho.`);
        continue;
      }
      const wanted = Math.max(current ?? 0, item.quantity);
      const quantity = ceiling(size, wanted);
      if (quantity < wanted) {
        notices.push(
          `${labelOf(size)}: quantidade ajustada para ${quantity}, o que há em estoque.`,
        );
      }
      if (quantity !== current) {
        await this.repository.save(userId, size.id, quantity);
      }
      quantities.set(size.id, quantity);
    }

    const cart = await this.get(userId);
    return { items: cart.items, notices: [...notices, ...cart.notices], hadItems: rows.length > 0 };
  }
}
