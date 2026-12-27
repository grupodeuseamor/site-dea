import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { type AuthenticatedRequest, SessionAuthGuard } from "../auth/session-auth.guard.js";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { type UuidParam, uuidParamSchema } from "../common/validation/common.schema.js";
import {
  type CancelOrderInput,
  type CreateOrderInput,
  cancelOrderSchema,
  createOrderSchema,
  type ListOrdersQuery,
  listOrdersQuerySchema,
  orderResponseSchema,
  paginatedOrdersResponseSchema,
} from "./orders.schema.js";
import { OrdersService } from "./orders.service.js";

/** O `SessionAuthGuard` sempre preenche `user` antes de chegar aqui. */
function userOf(request: AuthenticatedRequest) {
  return request.user as NonNullable<AuthenticatedRequest["user"]>;
}

@ApiTags("Pedidos")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@Controller("orders")
@UseGuards(SessionAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: "Cria o pedido e reserva o estoque" })
  @ApiCreatedResponse({ schema: toOpenApiSchema(orderResponseSchema) })
  @ApiConflictResponse({ description: "Estoque insuficiente ou preço alterado" })
  create(
    @Req() req: AuthenticatedRequest,
    @Body({ schema: createOrderSchema }) body: CreateOrderInput,
  ) {
    return this.ordersService.create(userOf(req), body);
  }

  @Get()
  @ApiOperation({ summary: "Lista os pedidos do usuário" })
  @ApiOkResponse({ schema: toOpenApiSchema(paginatedOrdersResponseSchema) })
  list(
    @Req() req: AuthenticatedRequest,
    @Query({ schema: listOrdersQuerySchema }) query: ListOrdersQuery,
  ) {
    return this.ordersService.listOwn(userOf(req).id, query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Detalhe de um pedido do usuário" })
  @ApiOkResponse({ schema: toOpenApiSchema(orderResponseSchema) })
  getById(@Req() req: AuthenticatedRequest, @Param({ schema: uuidParamSchema }) params: UuidParam) {
    return this.ordersService.getOwn(userOf(req).id, params.id);
  }

  @Post(":id/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancela um pedido ainda não pago" })
  @ApiOkResponse({ schema: toOpenApiSchema(orderResponseSchema) })
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: cancelOrderSchema }) body: CancelOrderInput,
  ) {
    return this.ordersService.cancelOwn(userOf(req).id, params.id, body);
  }
}
