import { Controller, Get, NotFoundException, Req, Res, VERSION_NEUTRAL } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiExcludeController } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import type { Env } from "../config/env.schema.js";
import { getPrometheusExporter } from "../telemetry/prometheus.js";

@ApiExcludeController()
@SkipThrottle()
@Controller({ path: "metrics", version: VERSION_NEUTRAL })
export class MetricsController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Get()
  getMetrics(@Req() req: Request, @Res() res: Response): void {
    const enabled = this.config.get("ENABLE_METRICS_ENDPOINT", { infer: true });
    const exporter = getPrometheusExporter();

    if (!enabled || !exporter) {
      throw new NotFoundException("Endpoint de métricas desabilitado.");
    }

    exporter.getMetricsRequestHandler(req, res);
  }
}
