import {
  type Attributes,
  type Meter,
  metrics,
  SpanStatusCode,
  type Tracer,
  trace,
} from "@opentelemetry/api";
import { SERVICE_NAME } from "./service-info.js";

const INSTRUMENTATION_NAME = process.env.OTEL_SERVICE_NAME || SERVICE_NAME;

export function getTracer(name = INSTRUMENTATION_NAME): Tracer {
  return trace.getTracer(name);
}

export function getMeter(name = INSTRUMENTATION_NAME): Meter {
  return metrics.getMeter(name);
}

export async function withSpan<T>(
  name: string,
  attributes: Attributes,
  fn: () => Promise<T>,
): Promise<T> {
  return getTracer().startActiveSpan(name, { attributes }, async (span) => {
    try {
      const result = await fn();
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (error) {
      span.recordException(error instanceof Error ? error : new Error(String(error)));
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    } finally {
      span.end();
    }
  });
}
