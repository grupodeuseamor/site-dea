import { SpanStatusCode, trace } from "@opentelemetry/api";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
  if (!endpoint) {
    return;
  }

  const [{ NodeSDK }, { OTLPTraceExporter }, { resourceFromAttributes }, semconv] =
    await Promise.all([
      import("@opentelemetry/sdk-node"),
      import("@opentelemetry/exporter-trace-otlp-http"),
      import("@opentelemetry/resources"),
      import("@opentelemetry/semantic-conventions"),
    ]);

  const base = endpoint.replace(/\/+$/, "");
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [semconv.ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME?.trim() || "dea-web",
      [semconv.ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: process.env.NODE_ENV ?? "development",
    }),
    traceExporter: new OTLPTraceExporter({
      url: `${base}/v1/traces`,
    }),
  });

  sdk.start();
}

export function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
): void {
  const activeSpan = trace.getActiveSpan();
  if (!activeSpan) {
    return;
  }

  const err = error instanceof Error ? error : new Error(String(error));
  activeSpan.recordException(err);
  activeSpan.setStatus({ code: SpanStatusCode.ERROR, message: err.message });
  activeSpan.setAttributes({
    "http.request.method": request.method,
    "http.route": context.routePath || request.path,
    "next.router_kind": context.routerKind,
    "next.route_type": context.routeType,
  });
}
