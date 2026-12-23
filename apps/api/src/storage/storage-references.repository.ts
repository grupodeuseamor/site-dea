import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";

@Injectable()
export class StorageReferencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Verifica se a URL ainda é referenciada por algum produto ou pelo destaque da home. */
  async isUrlReferenced(url: string): Promise<boolean> {
    return withSpan(
      "storage.references.isUrlReferenced",
      { "db.system": "postgresql" },
      async () => {
        const [productImageCount, storeSettingsCount] = await Promise.all([
          this.prisma.productImage.count({ where: { url } }),
          this.prisma.storeSettings.count({ where: { featuredImageUrl: url } }),
        ]);
        return productImageCount > 0 || storeSettingsCount > 0;
      },
    );
  }
}
