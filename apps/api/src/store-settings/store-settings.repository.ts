import { Injectable } from "@nestjs/common";
import { rethrowPrismaAsHttpException } from "../common/prisma/prisma-error.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";
import { STORE_SETTINGS_INCLUDE, type StoreSettingsWithProduct } from "./store-settings.mapper.js";

const SINGLETON_ID = 1;

@Injectable()
export class StoreSettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(): Promise<StoreSettingsWithProduct | null> {
    return withSpan("store_settings.repository.find", { "db.system": "postgresql" }, async () =>
      this.prisma.storeSettings.findUnique({
        where: { id: SINGLETON_ID },
        include: STORE_SETTINGS_INCLUDE,
      }),
    );
  }

  async upsert(data: {
    featuredProductId: string | null;
    featuredImageUrl: string | null;
    featuredImageAlt: string | null;
  }): Promise<StoreSettingsWithProduct> {
    return withSpan("store_settings.repository.upsert", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.storeSettings.upsert({
          where: { id: SINGLETON_ID },
          create: {
            id: SINGLETON_ID,
            ...data,
          },
          update: data,
          include: STORE_SETTINGS_INCLUDE,
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "configuração da loja");
      }
    });
  }
}
