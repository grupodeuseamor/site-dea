import { Controller, Get, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { HealthCheck, HealthCheckService } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import { PrismaService } from "../prisma/prisma.service.js";

@ApiTags("Health")
@SkipThrottle()
@Controller({ path: "health", version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prisma: PrismaService,
  ) {}

  @Get("live")
  @HealthCheck()
  @ApiOperation({ summary: "Liveness probe (verifica se o processo está ativo)" })
  @ApiOkResponse({ description: "Processo em execução" })
  live() {
    return this.health.check([]);
  }

  @Get("ready")
  @HealthCheck()
  @ApiOperation({ summary: "Readiness probe (verifica API e PostgreSQL)" })
  @ApiOkResponse({ description: "API e banco prontos para receber requisições" })
  ready() {
    return this.health.check([
      async () => {
        await this.prisma.ping();
        return { database: { status: "up" } };
      },
    ]);
  }
}
