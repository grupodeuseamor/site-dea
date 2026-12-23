import { Controller, Get, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { HealthCheck, HealthCheckService } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";

@ApiTags("Health")
@SkipThrottle()
@Controller({ path: "health", version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  @Get("live")
  @HealthCheck()
  @ApiOperation({ summary: "Liveness probe (verifica se o processo está ativo)" })
  @ApiOkResponse({ description: "Processo em execução" })
  live() {
    return this.health.check([]);
  }

  @Get("ready")
  @HealthCheck()
  @ApiOperation({ summary: "Readiness probe (verifica se a API está pronta para tráfego)" })
  @ApiOkResponse({ description: "API pronta para receber requisições" })
  ready() {
    return this.health.check([]);
  }
}
