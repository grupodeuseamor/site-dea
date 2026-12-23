import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ProductsRepository } from "../products/products.repository.js";
import { MediaCleanupService } from "../storage/media-cleanup.service.js";
import { observeCatalogOperation } from "../telemetry/catalog-metrics.js";
import { withSpan } from "../telemetry/telemetry.js";
import {
  toAdminStoreSettingsResponse,
  toPublicStoreSettingsResponse,
} from "./store-settings.mapper.js";
import { StoreSettingsRepository } from "./store-settings.repository.js";
import type {
  AdminStoreSettingsResponse,
  PublicStoreSettingsResponse,
  UpdateStoreSettingsInput,
} from "./store-settings.schema.js";

@Injectable()
export class StoreSettingsService {
  private readonly logger = new Logger(StoreSettingsService.name);

  constructor(
    private readonly storeSettingsRepository: StoreSettingsRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly mediaCleanupService: MediaCleanupService,
  ) {}

  async getPublic(): Promise<PublicStoreSettingsResponse> {
    return observeCatalogOperation("store_settings", "get", () =>
      withSpan(
        "store_settings.service.getPublic",
        { "catalog.entity": "store_settings", "catalog.operation": "get" },
        async () => {
          const settings = await this.storeSettingsRepository.find();
          return toPublicStoreSettingsResponse(settings);
        },
      ),
    );
  }

  async getAdmin(): Promise<AdminStoreSettingsResponse> {
    return observeCatalogOperation("store_settings", "get", () =>
      withSpan(
        "store_settings.service.getAdmin",
        { "catalog.entity": "store_settings", "catalog.operation": "get" },
        async () => {
          const settings = await this.storeSettingsRepository.find();
          return toAdminStoreSettingsResponse(settings);
        },
      ),
    );
  }

  async update(input: UpdateStoreSettingsInput): Promise<AdminStoreSettingsResponse> {
    return observeCatalogOperation("store_settings", "update", () =>
      withSpan(
        "store_settings.service.update",
        { "catalog.entity": "store_settings", "catalog.operation": "update" },
        async () => {
          if (input.featuredProductId !== null) {
            const product = await this.productsRepository.findById(input.featuredProductId, false);
            if (!product) {
              throw new NotFoundException("Produto destaque não encontrado.");
            }
          }

          const previous = await this.storeSettingsRepository.find();

          const updated = await this.storeSettingsRepository.upsert({
            featuredProductId: input.featuredProductId,
            featuredImageUrl: input.featuredImageUrl,
            featuredImageAlt: input.featuredImageAlt,
          });

          const previousImageUrl = previous?.featuredImageUrl ?? null;
          if (previousImageUrl && previousImageUrl !== updated.featuredImageUrl) {
            await this.mediaCleanupService.discardIfUnused([previousImageUrl]);
          }

          this.logger.log(
            {
              featuredProductId: updated.featuredProductId,
              hasCustomHeroImage: Boolean(updated.featuredImageUrl),
            },
            "Configuração de destaque da loja atualizada",
          );

          return toAdminStoreSettingsResponse(updated);
        },
      ),
    );
  }
}
