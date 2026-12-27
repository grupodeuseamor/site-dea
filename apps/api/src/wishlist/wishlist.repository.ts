import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";

const PRODUCT_SIZE_INCLUDE = {
  product: { include: { images: { orderBy: { position: "asc" }, take: 1 } } },
} satisfies Prisma.ProductSizeInclude;

const DEMAND_INCLUDE = {
  productSize: { include: PRODUCT_SIZE_INCLUDE },
  user: {
    select: {
      id: true,
      name: true,
      phone: true,
      oauthAccounts: { select: { email: true }, orderBy: { createdAt: "asc" } },
    },
  },
} satisfies Prisma.WishlistItemInclude;

export type WishlistProductSize = Prisma.ProductSizeGetPayload<{
  include: typeof PRODUCT_SIZE_INCLUDE;
}>;

export type WishlistRow = Prisma.WishlistItemGetPayload<{
  include: { productSize: { include: typeof PRODUCT_SIZE_INCLUDE } };
}>;

export type DemandRow = Prisma.WishlistItemGetPayload<{ include: typeof DEMAND_INCLUDE }>;

@Injectable()
export class WishlistRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Itens de produtos ou tamanhos retirados da loja ficam guardados, mas não aparecem. */
  async findByUser(userId: string): Promise<WishlistRow[]> {
    return withSpan("wishlist.repository.findByUser", { "db.system": "postgresql" }, async () =>
      this.prisma.wishlistItem.findMany({
        where: {
          userId,
          productSize: {
            active: true,
            deletedAt: null,
            product: { active: true, deletedAt: null },
          },
        },
        include: { productSize: { include: PRODUCT_SIZE_INCLUDE } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );
  }

  async findProductSize(id: string): Promise<WishlistProductSize | null> {
    return withSpan(
      "wishlist.repository.findProductSize",
      { "db.system": "postgresql" },
      async () =>
        this.prisma.productSize.findUnique({ where: { id }, include: PRODUCT_SIZE_INCLUDE }),
    );
  }

  /** Interesses em tamanhos sem estoque, do mais antigo ao mais novo. */
  async findDemand(): Promise<DemandRow[]> {
    return withSpan("wishlist.repository.findDemand", { "db.system": "postgresql" }, async () =>
      this.prisma.wishlistItem.findMany({
        where: {
          productSize: { stockQuantity: 0, deletedAt: null, product: { deletedAt: null } },
        },
        include: DEMAND_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  }

  async save(userId: string, productSizeId: string, quantity: number): Promise<void> {
    await withSpan("wishlist.repository.save", { "db.system": "postgresql" }, async () =>
      this.prisma.wishlistItem.upsert({
        where: { userId_productSizeId: { userId, productSizeId } },
        create: { userId, productSizeId, quantity },
        update: { quantity },
      }),
    );
  }

  async remove(userId: string, productSizeId: string): Promise<void> {
    await withSpan("wishlist.repository.remove", { "db.system": "postgresql" }, async () =>
      this.prisma.wishlistItem.deleteMany({ where: { userId, productSizeId } }),
    );
  }
}
