import { type Meter, metrics, type Tracer, trace } from "@opentelemetry/api";

const SERVICE_NAME = process.env.OTEL_SERVICE_NAME || "dea-api";

export function getTracer(name = SERVICE_NAME): Tracer {
  return trace.getTracer(name);
}

export function getMeter(name = SERVICE_NAME): Meter {
  return metrics.getMeter(name);
}
