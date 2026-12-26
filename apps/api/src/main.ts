import "reflect-metadata";
import { VersioningType } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { setupOpenApi } from "./common/openapi/setup-openapi.js";
import type { Env } from "./config/env.schema.js";
import { SERVICE_VERSION } from "./telemetry/service-info.js";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(Logger);
  app.useLogger(logger);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const enableDocs = config.get("ENABLE_DOCS", { infer: true });
  const enableMetrics = config.get("ENABLE_METRICS_ENDPOINT", { infer: true });
  const corsOrigins = config.get("CORS_ORIGINS", { infer: true });
  const port = config.get("PORT", { infer: true });

  app.use(
    helmet({
      // Relaxa CSP apenas quando o Swagger UI é servido no mesmo processo.
      contentSecurityPolicy: enableDocs ? false : undefined,
    }),
  );

  app.use(cookieParser());

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix("api", {
    exclude: ["health/{*path}", "metrics"],
  });

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: "1",
  });

  setupOpenApi(app, {
    enabled: enableDocs,
    version: SERVICE_VERSION,
  });

  app.enableShutdownHooks();

  await app.listen(port, "0.0.0.0");

  logger.log(`DEA API disponível em http://localhost:${port}/api/v1`, "Bootstrap");
  logger.log(`Health probes em http://localhost:${port}/health/live e /health/ready`, "Bootstrap");
  if (enableDocs) {
    logger.log(`OpenAPI/Swagger disponível em http://localhost:${port}/docs`, "Bootstrap");
  }
  if (enableMetrics) {
    logger.log(`Métricas Prometheus disponíveis em http://localhost:${port}/metrics`, "Bootstrap");
  }
}

void bootstrap();
