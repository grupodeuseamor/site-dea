import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Roles } from "../auth/roles.decorator.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { SessionAuthGuard } from "../auth/session-auth.guard.js";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { UserRole } from "../generated/prisma/client.js";
import {
  adminStoreSettingsResponseSchema,
  type UpdateStoreSettingsInput,
  updateStoreSettingsSchema,
} from "./store-settings.schema.js";
import { StoreSettingsService } from "./store-settings.service.js";

@ApiTags("Admin · Store Settings")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@ApiForbiddenResponse({ description: "Usuário sem permissão de administrador" })
@Controller("admin/store-settings")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class StoreSettingsAdminController {
  constructor(private readonly storeSettingsService: StoreSettingsService) {}

  @Get()
  @ApiOperation({ summary: "Obtém a configuração administrativa de destaque da loja" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminStoreSettingsResponseSchema) })
  get() {
    return this.storeSettingsService.getAdmin();
  }

  @Put()
  @ApiOperation({ summary: "Define o produto destaque e a imagem opcional do banner" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminStoreSettingsResponseSchema) })
  update(@Body({ schema: updateStoreSettingsSchema }) body: UpdateStoreSettingsInput) {
    return this.storeSettingsService.update(body);
  }
}
