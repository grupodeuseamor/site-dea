import { randomUUID } from "node:crypto";
import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { AuthModule } from "./auth/auth.module.js";
import { CartModule } from "./cart/cart.module.js";
import { ProblemDetailsFilter } from "./common/filters/problem-details.filter.js";
import { type Env, validateEnv } from "./config/env.schema.js";
import { HealthModule } from "./health/health.module.js";
import { OrdersModule } from "./orders/orders.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProductsModule } from "./products/products.module.js";
import { StorageModule } from "./storage/storage.module.js";
import { StoreSettingsModule } from "./store-settings/store-settings.module.js";
import { TagsModule } from "./tags/tags.module.js";
import { serializeRequestForLog } from "./telemetry/http-log-serializers.js";
import { HttpMetricsInterceptor } from "./telemetry/http-metrics.interceptor.js";
import { UNMONITORED_PATHS } from "./telemetry/service-info.js";
import { WishlistModule } from "./wishlist/wishlist.module.js";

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
              paths: [
                "req.headers.authorization",
                "req.headers.cookie",
                'res.headers["set-cookie"]',
              ],
              remove: true,
            },
            serializers: {
              req: serializeRequestForLog,
            },
            autoLogging: {
              ignore: (req) => {
                const url = (req.url ?? "").split("?")[0] ?? "";
                return UNMONITORED_PATHS.has(url);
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
    PrismaModule,
    HealthModule,
    AuthModule,
    StorageModule,
    TagsModule,
    ProductsModule,
    StoreSettingsModule,
    OrdersModule,
    CartModule,
    WishlistModule,
  ],
  providers: [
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
