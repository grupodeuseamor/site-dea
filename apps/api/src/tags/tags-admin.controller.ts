import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import { type UuidParam, uuidParamSchema } from "../common/validation/common.schema.js";
import {
  adminTagResponseSchema,
  type CreateTagInput,
  createTagSchema,
  type ListAdminTagsQuery,
  listAdminTagsQuerySchema,
  paginatedAdminTagsResponseSchema,
  type UpdateTagInput,
  updateTagSchema,
} from "./tags.schema.js";
import { TagsService } from "./tags.service.js";

@ApiTags("Admin · Tags")
@Controller("admin/tags")
export class TagsAdminController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({ summary: "Lista paginada administrativa de tags" })
  @ApiOkResponse({ schema: toOpenApiSchema(paginatedAdminTagsResponseSchema) })
  list(@Query({ schema: listAdminTagsQuerySchema }) query: ListAdminTagsQuery) {
    return this.tagsService.listAdmin(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Obtém detalhes administrativos de uma tag" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminTagResponseSchema) })
  getById(@Param({ schema: uuidParamSchema }) params: UuidParam) {
    return this.tagsService.getByIdAdmin(params.id);
  }

  @Post()
  @ApiOperation({ summary: "Cria uma nova tag" })
  @ApiCreatedResponse({ schema: toOpenApiSchema(adminTagResponseSchema) })
  create(@Body({ schema: createTagSchema }) body: CreateTagInput) {
    return this.tagsService.create(body);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Atualiza uma tag existente" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminTagResponseSchema) })
  update(
    @Param({ schema: uuidParamSchema }) params: UuidParam,
    @Body({ schema: updateTagSchema }) body: UpdateTagInput,
  ) {
    return this.tagsService.update(params.id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Remove uma tag (soft delete)" })
  @ApiOkResponse({ schema: toOpenApiSchema(adminTagResponseSchema) })
  remove(@Param({ schema: uuidParamSchema }) params: UuidParam) {
    return this.tagsService.softDelete(params.id);
  }
}
