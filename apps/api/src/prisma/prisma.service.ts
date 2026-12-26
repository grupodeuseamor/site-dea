import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import type { Env } from "../config/env.schema.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { recordDbHealthcheckDuration } from "../telemetry/db-metrics.js";
import { observeDuration } from "../telemetry/duration.js";
import { withSpan } from "../telemetry/telemetry.js";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(config: ConfigService<Env, true>) {
    const connectionString = config.get("DATABASE_URL", { infer: true });
    const adapter = new PrismaPg({ connectionString });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log("Conexão com PostgreSQL inicializada.");
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log("Conexão com PostgreSQL encerrada.");
  }

  async ping(): Promise<void> {
    await observeDuration(
      () =>
        withSpan("db.healthcheck", { "db.system": "postgresql" }, async () => {
          await this.$queryRaw`SELECT 1`;
        }),
      recordDbHealthcheckDuration,
    );
  }
}
