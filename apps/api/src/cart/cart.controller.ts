import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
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
  cartResponseSchema,
  type MergeCartInput,
  mergeCartSchema,
  mergedCartResponseSchema,
  type SetCartItemInput,
  setCartItemSchema,
} from "./cart.schema.js";
import { CartService } from "./cart.service.js";

/** O `SessionAuthGuard` sempre preenche `user` antes de chegar aqui. */
function userIdOf(request: AuthenticatedRequest) {
  return (request.user as NonNullable<AuthenticatedRequest["user"]>).id;
}

/** Em `items/:id`, o `id` é o do tamanho do produto (`productSizeId`). */
@ApiTags("Carrinho")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@Controller("cart")
@UseGuards(SessionAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: "Carrinho salvo do usuário" })
  @ApiOkResponse({ schema: toOpenApiSchema(cartResponseSchema) })
  get(@Req() req: AuthenticatedRequest) {
    return this.cartService.get(userIdOf(req));
  }

  @Post("merge")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Junta o carrinho do navegador ao da conta" })
  @ApiOkResponse({ schema: toOpenApiSchema(mergedCartResponseSchema) })
  merge(@Req() req: AuthenticatedRequest, @Body({ schema: mergeCartSchema }) body: MergeCartInput) {
    return this.cartService.merge(userIdOf(req), body);
  }

  @Put("items/:id")
  @ApiOperation({ summary: "Define a quantidade de um item" })
  @ApiOkResponse({ schema: toOpenApiSchema(cartResponseSchema) })
  setItem(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: setCartItemSchema }) body: SetCartItemInput,
  ) {
    return this.cartService.setItem(userIdOf(req), params.id, body.quantity);
  }

  @Delete("items/:id")
  @ApiOperation({ summary: "Remove um item" })
  @ApiOkResponse({ schema: toOpenApiSchema(cartResponseSchema) })
  removeItem(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
  ) {
    return this.cartService.removeItem(userIdOf(req), params.id);
  }

  @Delete()
  @ApiOperation({ summary: "Esvazia o carrinho" })
  @ApiOkResponse({ schema: toOpenApiSchema(cartResponseSchema) })
  clear(@Req() req: AuthenticatedRequest) {
    return this.cartService.clear(userIdOf(req));
  }
}
