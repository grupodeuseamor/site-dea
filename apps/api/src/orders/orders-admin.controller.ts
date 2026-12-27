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
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Roles } from "../auth/roles.decorator.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { type AuthenticatedRequest, SessionAuthGuard } from "../auth/session-auth.guard.js";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { type UuidParam, uuidParamSchema } from "../common/validation/common.schema.js";
import { UserRole } from "../generated/prisma/client.js";
import {
  type AdminAdvanceOrderInput,
  type AdminCancelOrderInput,
  adminAdvanceOrderSchema,
  adminCancelOrderSchema,
  adminOrderResponseSchema,
  type ListAdminOrdersQuery,
  listAdminOrdersQuerySchema,
  paginatedAdminOrdersResponseSchema,
} from "./orders.schema.js";
import { OrdersService } from "./orders.service.js";

@ApiTags("Admin · Pedidos")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@ApiForbiddenResponse({ description: "Usuário sem permissão de administrador" })
@Controller("admin/orders")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class OrdersAdminController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({ summary: "Lista paginada de pedidos" })
  @ApiOkResponse({ schema: toOpenApiSchema(paginatedAdminOrdersResponseSchema) })
  list(@Query({ schema: listAdminOrdersQuerySchema }) query: ListAdminOrdersQuery) {
    return this.ordersService.listAdmin(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Detalhe administrativo de um pedido" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminOrderResponseSchema) })
  getById(@Param({ schema: uuidParamSchema }) params: UuidParam) {
    return this.ordersService.getAdmin(params.id);
  }

  @Post(":id/advance")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Avança o pedido para o próximo status" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminOrderResponseSchema) })
  advance(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: adminAdvanceOrderSchema }) body: AdminAdvanceOrderInput,
  ) {
    return this.ordersService.advance(req.user?.id ?? "", params.id, body);
  }

  @Post(":id/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancela o pedido e devolve o estoque" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminOrderResponseSchema) })
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: adminCancelOrderSchema }) body: AdminCancelOrderInput,
  ) {
    return this.ordersService.cancelAdmin(req.user?.id ?? "", params.id, body);
  }
}
