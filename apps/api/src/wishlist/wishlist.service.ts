import { ConflictException, Injectable, Logger } from "@nestjs/common";
import { traceWishlistOperation } from "../telemetry/wishlist-metrics.js";
import { toDemandResponse, toWishlistItemResponse } from "./wishlist.mapper.js";
import { WishlistRepository } from "./wishlist.repository.js";
import {
  MAX_WISHLIST_LINES,
  type WishlistDemandResponse,
  type WishlistResponse,
} from "./wishlist.schema.js";

@Injectable()
export class WishlistService {
  private readonly logger = new Logger(WishlistService.name);

  constructor(private readonly repository: WishlistRepository) {}

  async list(userId: string): Promise<WishlistResponse> {
    return traceWishlistOperation("list", "wishlist.list", async () => {
      const rows = await this.repository.findByUser(userId);
      return { items: rows.map(toWishlistItemResponse) };
    });
  }

  /** Só tamanhos esgotados de produtos visíveis na loja entram na lista. */
  async setItem(
    userId: string,
    productSizeId: string,
    quantity: number,
  ): Promise<WishlistResponse> {
    await traceWishlistOperation("save", "wishlist.save", async () => {
      const size = await this.repository.findProductSize(productSizeId);
      if (!size?.active || size.deletedAt || !size.product.active || size.product.deletedAt) {
        throw new ConflictException("Este item não está mais disponível na loja.");
      }
      if (size.stockQuantity > 0) {
        throw new ConflictException("Este item está em estoque: adicione ao carrinho.");
      }
      const rows = await this.repository.findByUser(userId);
      const isNew = !rows.some((row) => row.productSizeId === productSizeId);
      if (isNew && rows.length >= MAX_WISHLIST_LINES) {
        throw new ConflictException(
          `A lista de interesse aceita até ${MAX_WISHLIST_LINES} itens diferentes.`,
        );
      }
      await this.repository.save(userId, productSizeId, quantity);
      this.logger.log("Item salvo na lista de interesse.");
    });
    return this.list(userId);
  }

  async removeItem(userId: string, productSizeId: string): Promise<WishlistResponse> {
    await traceWishlistOperation("remove", "wishlist.remove", async () => {
      await this.repository.remove(userId, productSizeId);
      this.logger.log("Item removido da lista de interesse.");
    });
    return this.list(userId);
  }

  /** Procura pelos tamanhos esgotados, para montar o pedido ao fornecedor. */
  async demand(): Promise<WishlistDemandResponse> {
    return traceWishlistOperation("demand", "wishlist.demand", async () =>
      toDemandResponse(await this.repository.findDemand()),
    );
  }
}
