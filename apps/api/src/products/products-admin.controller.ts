import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { z } from "zod";
import { Roles } from "../auth/roles.decorator.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { SessionAuthGuard } from "../auth/session-auth.guard.js";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { type UuidParam, uuidParamSchema } from "../common/validation/common.schema.js";
import { UserRole } from "../generated/prisma/client.js";
import {
  adminProductImageResponseSchema,
  adminProductResponseSchema,
  adminProductSizeResponseSchema,
  type CreateProductImageInput,
  type CreateProductInput,
  type CreateProductSizeInput,
  createProductImageSchema,
  createProductSchema,
  createProductSizeSchema,
  type ListAdminProductsQuery,
  listAdminProductsQuerySchema,
  type ProductIdParam,
  type ProductImageParam,
  type ProductSizeParam,
  paginatedAdminProductsResponseSchema,
  productIdParamSchema,
  productImageParamSchema,
  productSizeParamSchema,
  type ReorderProductImagesInput,
  type ReplaceProductTagsInput,
  reorderProductImagesSchema,
  replaceProductTagsSchema,
  type SaveProductInput,
  saveProductSchema,
  type UpdateProductImageInput,
  type UpdateProductInput,
  type UpdateProductSizeInput,
  updateProductImageSchema,
  updateProductSchema,
  updateProductSizeSchema,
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

  @Patch(":id")
  @ApiOperation({ summary: "Atualiza um produto existente" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductResponseSchema) })
  update(
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: updateProductSchema }) body: UpdateProductInput,
  ) {
    return this.productsService.update(params.id, body);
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

  @Post(":productId/sizes")
  @ApiOperation({ summary: "Adiciona (ou restaura) um tamanho no produto" })
  @ApiCreatedResponse({ schema: toOpenApiSchema(adminProductSizeResponseSchema) })
  addSize(
    @Param({ schema: productIdParamSchema }) params: ProductIdParam,
    @Body({ schema: createProductSizeSchema }) body: CreateProductSizeInput,
  ) {
    return this.productsService.addSize(params.productId, body);
  }

  @Patch(":productId/sizes/:sizeId")
  @ApiOperation({ summary: "Atualiza estoque ou ativação de um tamanho do produto" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductSizeResponseSchema) })
  updateSize(
    @Param({ schema: productSizeParamSchema }) params: ProductSizeParam,
    @Body({ schema: updateProductSizeSchema }) body: UpdateProductSizeInput,
  ) {
    return this.productsService.updateSize(params.productId, params.sizeId, body);
  }

  @Delete(":productId/sizes/:sizeId")
  @ApiOperation({ summary: "Remove um tamanho do produto (soft delete)" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductSizeResponseSchema) })
  removeSize(@Param({ schema: productSizeParamSchema }) params: ProductSizeParam) {
    return this.productsService.softDeleteSize(params.productId, params.sizeId);
  }

  @Post(":productId/images")
  @ApiOperation({ summary: "Adiciona uma imagem ao produto" })
  @ApiCreatedResponse({ schema: toOpenApiSchema(adminProductImageResponseSchema) })
  addImage(
    @Param({ schema: productIdParamSchema }) params: ProductIdParam,
    @Body({ schema: createProductImageSchema }) body: CreateProductImageInput,
  ) {
    return this.productsService.addImage(params.productId, body);
  }

  @Patch(":productId/images/:imageId")
  @ApiOperation({ summary: "Atualiza URL ou texto alternativo de uma imagem do produto" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductImageResponseSchema) })
  updateImage(
    @Param({ schema: productImageParamSchema }) params: ProductImageParam,
    @Body({ schema: updateProductImageSchema }) body: UpdateProductImageInput,
  ) {
    return this.productsService.updateImage(params.productId, params.imageId, body);
  }

  @Put(":productId/images/reorder")
  @ApiOperation({ summary: "Reordena todas as imagens do produto (posições 1..N)" })
  @ApiOkResponse({ schema: toOpenApiSchema(z.array(adminProductImageResponseSchema)) })
  reorderImages(
    @Param({ schema: productIdParamSchema }) params: ProductIdParam,
    @Body({ schema: reorderProductImagesSchema }) body: ReorderProductImagesInput,
  ) {
    return this.productsService.reorderImages(params.productId, body);
  }

  @Delete(":productId/images/:imageId")
  @ApiOperation({ summary: "Remove fisicamente uma imagem e recompacta posições 1..N" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductImageResponseSchema) })
  removeImage(@Param({ schema: productImageParamSchema }) params: ProductImageParam) {
    return this.productsService.deleteImage(params.productId, params.imageId);
  }

  @Put(":productId/tags")
  @ApiOperation({ summary: "Substitui as tags vinculadas ao produto" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminProductResponseSchema) })
  replaceTags(
    @Param({ schema: productIdParamSchema }) params: ProductIdParam,
    @Body({ schema: replaceProductTagsSchema }) body: ReplaceProductTagsInput,
  ) {
    return this.productsService.replaceTags(params.productId, body);
  }
}
