import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";

const PRODUCT_SIZE_INCLUDE = {
  product: { include: { images: { orderBy: { position: "asc" }, take: 1 } } },
} satisfies Prisma.ProductSizeInclude;

export type CartProductSize = Prisma.ProductSizeGetPayload<{
  include: typeof PRODUCT_SIZE_INCLUDE;
}>;

export type CartRow = Prisma.CartItemGetPayload<{
  include: { productSize: { include: typeof PRODUCT_SIZE_INCLUDE } };
}>;

@Injectable()
export class CartRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUser(userId: string): Promise<CartRow[]> {
    return withSpan("cart.repository.findByUser", { "db.system": "postgresql" }, async () =>
      this.prisma.cartItem.findMany({
        where: { userId },
        include: { productSize: { include: PRODUCT_SIZE_INCLUDE } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  }

  async findProductSizes(ids: string[]): Promise<CartProductSize[]> {
    return withSpan("cart.repository.findProductSizes", { "db.system": "postgresql" }, async () =>
      this.prisma.productSize.findMany({
        where: { id: { in: ids } },
        include: PRODUCT_SIZE_INCLUDE,
      }),
    );
  }

  async save(userId: string, productSizeId: string, quantity: number): Promise<void> {
    await withSpan("cart.repository.save", { "db.system": "postgresql" }, async () =>
      this.prisma.cartItem.upsert({
        where: { userId_productSizeId: { userId, productSizeId } },
        create: { userId, productSizeId, quantity },
        update: { quantity },
      }),
    );
  }

  /** Sem `productSizeIds`, esvazia o carrinho. */
  async remove(userId: string, productSizeIds?: string[]): Promise<void> {
    await withSpan("cart.repository.remove", { "db.system": "postgresql" }, async () =>
      this.prisma.cartItem.deleteMany({
        where: { userId, ...(productSizeIds ? { productSizeId: { in: productSizeIds } } : {}) },
      }),
    );
  }
}
