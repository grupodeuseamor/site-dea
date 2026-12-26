import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiCreatedResponse,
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
import { type UuidParam, uuidParamSchema } from "../common/validation/common.schema.js";
import { UserRole } from "../generated/prisma/client.js";
import {
  adminProductResponseSchema,
  type CreateProductInput,
  createProductSchema,
  type ListAdminProductsQuery,
  listAdminProductsQuerySchema,
  paginatedAdminProductsResponseSchema,
  type SaveProductInput,
  saveProductSchema,
} from "./products.schema.js";
import { ProductsService } from "./products.service.js";

@ApiTags("Admin · Products")
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: "Sessão ausente, inválida ou expirada" })
@ApiForbiddenResponse({ description: "Usuário sem permissão de administrador" })
@Controller("admin/products")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class ProductsAdminController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({ summary: "Lista paginada administrativa de produtos" })
  @ApiOkResponse({ schema: toOpenApiSchema(paginatedAdminProductsResponseSchema) })
  list(@Query({ schema: listAdminProductsQuerySchema }) query: ListAdminProductsQuery) {
    return this.productsService.listAdmin(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Obtém detalhes administrativos de um produto" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductResponseSchema) })
  getById(@Param({ schema: uuidParamSchema }) params: UuidParam) {
    return this.productsService.getByIdAdmin(params.id);
  }

  @Post()
  @ApiOperation({ summary: "Cria um novo produto (exige ao menos 1 tamanho)" })
  @ApiCreatedResponse({ schema: toOpenApiSchema(adminProductResponseSchema) })
  create(@Body({ schema: createProductSchema }) body: CreateProductInput) {
    return this.productsService.create(body);
  }

  @Put(":id")
  @ApiOperation({
    summary: "Salva o produto completo (dados, tags, tamanhos e imagens) em uma única transação",
  })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductResponseSchema) })
  saveFull(
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: saveProductSchema }) body: SaveProductInput,
  ) {
    return this.productsService.saveFull(params.id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Remove um produto (soft delete)" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductResponseSchema) })
  remove(@Param({ schema: uuidParamSchema }) params: UuidParam) {
    return this.productsService.softDelete(params.id);
  }
}
