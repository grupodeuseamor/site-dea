import { Controller, Get, UseGuards } from "@nestjs/common";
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
import { wishlistDemandResponseSchema } from "./wishlist.schema.js";
import { WishlistService } from "./wishlist.service.js";

@ApiTags("Admin · Lista de interesse")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@ApiForbiddenResponse({ description: "Usuário sem permissão de administrador" })
@Controller("admin/wishlist")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class WishlistAdminController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  @ApiOperation({ summary: "Procura pelos tamanhos esgotados" })
  @ApiOkResponse({ schema: toOpenApiSchema(wishlistDemandResponseSchema) })
  demand() {
    return this.wishlistService.demand();
  }
}
