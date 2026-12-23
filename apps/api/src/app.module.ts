import { randomUUID } from "node:crypto";
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { AppController } from "./app.controller.js";
import { AppService } from "./app.service.js";
import { ProblemDetailsFilter } from "./common/filters/problem-details.filter.js";
import { type Env, validateEnv } from "./config/env.schema.js";
import { HealthModule } from "./health/health.module.js";
import { HttpMetricsInterceptor } from "./telemetry/http-metrics.interceptor.js";

const SILENT_LOG_PATHS = new Set(["/health/live", "/health/ready", "/metrics"]);

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const nodeEnv = config.get("NODE_ENV", { infer: true });
        const level = config.get("LOG_LEVEL", { infer: true });

        return {
          pinoHttp: {
            level,
            genReqId: (req, res) => {
              const incoming = req.headers["x-request-id"];
              const id =
                typeof incoming === "string" && incoming.length > 0 ? incoming : randomUUID();
              res.setHeader("x-request-id", id);
              return id;
            },
            redact: {
              paths: ["req.headers.authorization", "req.headers.cookie"],
              remove: true,
            },
            autoLogging: {
              ignore: (req) => {
                const url = (req.url ?? "").split("?")[0] ?? "";
                return SILENT_LOG_PATHS.has(url);
              },
            },
            ...(nodeEnv === "development"
              ? {
                  transport: {
                    target: "pino-pretty",
                    options: {
                      singleLine: true,
                      colorize: true,
                      translateTime: "SYS:HH:MM:ss.l",
                    },
                  },
                }
              : {}),
          },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [
          {
            name: "default",
            ttl: config.get("RATE_LIMIT_TTL_MS", { infer: true }),
            limit: config.get("RATE_LIMIT_LIMIT", { infer: true }),
          },
        ],
      }),
    }),
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_PIPE,
      useFactory: () => new StandardSchemaValidationPipe({ transform: true }),
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpMetricsInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: ProblemDetailsFilter,
    },
  ],
})
export class AppModule {}
