import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { AppService, type HelloResponse } from "./app.service.js";
import { toOpenApiSchema } from "./common/openapi/setup-openapi.js";

const helloResponseSchema = z.object({
  message: z.string().describe("Mensagem de status da API"),
});

@ApiTags("Root")
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: "Verifica se a API está respondendo (v1)" })
  @ApiOkResponse({
    description: "API disponível",
    schema: toOpenApiSchema(helloResponseSchema),
  })
  getHello(): HelloResponse {
    return this.appService.getHello();
  }
}
