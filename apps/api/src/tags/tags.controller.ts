import { Controller, Get, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { toOpenApiSchema } from "../common/openapi/setup-openapi.js";
import {
  type ListTagsQuery,
  listTagsQuerySchema,
  paginatedPublicTagsResponseSchema,
} from "./tags.schema.js";
import { TagsService } from "./tags.service.js";

@ApiTags("Tags")
@Controller("tags")
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({ summary: "Lista paginada de tags ativas" })
  @ApiOkResponse({ schema: toOpenApiSchema(paginatedPublicTagsResponseSchema) })
  list(@Query({ schema: listTagsQuerySchema }) query: ListTagsQuery) {
    return this.tagsService.listPublic(query);
  }
}
