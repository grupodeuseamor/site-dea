import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { publicStoreSettingsResponseSchema } from "./store-settings.schema.js";
import { StoreSettingsService } from "./store-settings.service.js";

@ApiTags("Store Settings")
@Controller("store-settings")
export class StoreSettingsController {
  constructor(private readonly storeSettingsService: StoreSettingsService) {}

  @Get()
  @ApiOperation({ summary: "Obtém o produto e imagem destaque ativos da vitrine" })
  @ApiOkResponse({ schema: toOpenApiSchema(publicStoreSettingsResponseSchema) })
  get() {
    return this.storeSettingsService.getPublic();
  }
}
