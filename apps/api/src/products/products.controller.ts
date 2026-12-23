import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { type SlugParam, slugParamSchema } from "../common/validation/common.schema.js";
import {
  type ListProductsQuery,
  listProductsQuerySchema,
  paginatedPublicProductsResponseSchema,
  publicProductResponseSchema,
} from "./products.schema.js";
import { ProductsService } from "./products.service.js";

@ApiTags("Products")
@Controller("products")
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({ summary: "Lista paginada de produtos ativos com filtros" })
  @ApiOkResponse({ schema: toOpenApiSchema(paginatedPublicProductsResponseSchema) })
  list(@Query({ schema: listProductsQuerySchema }) query: ListProductsQuery) {
    return this.productsService.listPublic(query);
  }

  @Get(":slug")
  @ApiOperation({ summary: "Obtém detalhes públicos de um produto pelo slug" })
  @ApiOkResponse({ schema: toOpenApiSchema(publicProductResponseSchema) })
  getBySlug(@Param({ schema: slugParamSchema }) params: SlugParam) {
    return this.productsService.getBySlugPublic(params.slug);
  }
}
