import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { z } from "zod";
import { ACCESS_COOKIE_NAME } from "../../auth/auth.constants.js";

export interface OpenApiOptions {
  enabled: boolean;
  version: string;
}

export function toOpenApiSchema(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { target: "openapi-3.0" }) as Record<string, unknown>;
}

export function setupOpenApi(app: INestApplication, options: OpenApiOptions): void {
  if (!options.enabled) {
    return;
  }

  const config = new DocumentBuilder()
    .setTitle("DEA API")
    .setDescription("API do Grupo de Jovens Deus é Amor")
    .setVersion(options.version)
    .addCookieAuth(ACCESS_COOKIE_NAME)
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("docs", app, document);
}
