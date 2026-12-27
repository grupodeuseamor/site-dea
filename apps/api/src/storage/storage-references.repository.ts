import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";

@Injectable()
export class StorageReferencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Verifica se a URL ainda é referenciada por produto, pedido ou destaque da home. */
  async isUrlReferenced(url: string): Promise<boolean> {
    return withSpan(
      "storage.references.isUrlReferenced",
      { "db.system": "postgresql" },
      async () => {
        const counts = await Promise.all([
          this.prisma.productImage.count({ where: { url } }),
          this.prisma.storeSettings.count({ where: { featuredImageUrl: url } }),
          this.prisma.orderItem.count({ where: { imageUrl: url } }),
        ]);
        return counts.some((count) => count > 0);
      },
    );
  }
}
