import { Body, Controller, Delete, Get, Param, Put, Req, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type AuthenticatedRequest, SessionAuthGuard } from "../auth/session-auth.guard.js";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { type UuidParam, uuidParamSchema } from "../common/validation/common.schema.js";
import {
  type SetWishlistItemInput,
  setWishlistItemSchema,
  wishlistResponseSchema,
} from "./wishlist.schema.js";
import { WishlistService } from "./wishlist.service.js";

/** O `SessionAuthGuard` sempre preenche `user` antes de chegar aqui. */
function userIdOf(request: AuthenticatedRequest) {
  return (request.user as NonNullable<AuthenticatedRequest["user"]>).id;
}

/** Em `items/:id`, o `id` é o do tamanho do produto (`productSizeId`). */
@ApiTags("Lista de interesse")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@Controller("wishlist")
@UseGuards(SessionAuthGuard)
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  @ApiOperation({ summary: "Lista de interesse do usuário" })
  @ApiOkResponse({ schema: toOpenApiSchema(wishlistResponseSchema) })
  list(@Req() req: AuthenticatedRequest) {
    return this.wishlistService.list(userIdOf(req));
  }

  @Put("items/:id")
  @ApiOperation({ summary: "Marca interesse em um tamanho esgotado" })
  @ApiOkResponse({ schema: toOpenApiSchema(wishlistResponseSchema) })
  setItem(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: setWishlistItemSchema }) body: SetWishlistItemInput,
  ) {
    return this.wishlistService.setItem(userIdOf(req), params.id, body.quantity);
  }

  @Delete("items/:id")
  @ApiOperation({ summary: "Remove o interesse" })
  @ApiOkResponse({ schema: toOpenApiSchema(wishlistResponseSchema) })
  removeItem(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
  ) {
    return this.wishlistService.removeItem(userIdOf(req), params.id);
  }
}
