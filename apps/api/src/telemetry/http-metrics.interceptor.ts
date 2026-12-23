import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { type Observable, tap } from "rxjs";
import { getMeter } from "./telemetry.js";

const IGNORED_PATHS = new Set(["/health/live", "/health/ready", "/metrics"]);

interface RouteLike {
  path?: string;
}

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  private readonly requestCount = getMeter().createCounter("http.server.request.count", {
    description: "Total de requisições HTTP atendidas pela API",
  });

  private readonly requestDuration = getMeter().createHistogram("http.server.request.duration", {
    description: "Duração das requisições HTTP em segundos",
    unit: "s",
  });

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    if (IGNORED_PATHS.has(request.path)) {
      return next.handle();
    }

    const startedAt = process.hrtime.bigint();

    const record = (): void => {
      const elapsedSeconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
      const routeObj = request.route as RouteLike | undefined;
      const route =
        typeof routeObj?.path === "string" ? `${request.baseUrl}${routeObj.path}` : "unmatched";

      const attributes = {
        "http.request.method": request.method,
        "http.route": route,
        "http.response.status_code": response.statusCode,
      };

      this.requestCount.add(1, attributes);
      this.requestDuration.record(elapsedSeconds, attributes);
    };

    return next.handle().pipe(
      tap({
        next: () => record(),
        error: () => record(),
      }),
    );
  }
}
