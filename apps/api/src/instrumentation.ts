import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { PrometheusExporter } from "@opentelemetry/exporter-prometheus";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { ExpressInstrumentation } from "@opentelemetry/instrumentation-express";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { NestInstrumentation } from "@opentelemetry/instrumentation-nestjs-core";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino";
import { RuntimeNodeInstrumentation } from "@opentelemetry/instrumentation-runtime-node";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";
import { type IMetricReader, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { NodeSDK } from "@opentelemetry/sdk-node";
import {
  ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from "@opentelemetry/semantic-conventions";
import { setPrometheusExporter } from "./telemetry/prometheus.js";
import { SERVICE_NAME, SERVICE_VERSION, UNMONITORED_PATHS } from "./telemetry/service-info.js";

function parseOptionalBoolean(value: string | undefined): boolean | undefined {
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

function normalizeOtlpUrl(endpoint: string, path: string): string {
  const base = endpoint.replace(/\/+$/, "");
  return `${base}${path}`;
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() || undefined;
const otelEnabled = parseOptionalBoolean(process.env.OTEL_ENABLED) ?? Boolean(otlpEndpoint);
const enableMetricsEndpoint =
  parseOptionalBoolean(process.env.ENABLE_METRICS_ENDPOINT) ?? nodeEnv !== "production";

if (otelEnabled || enableMetricsEndpoint) {
  const serviceName = process.env.OTEL_SERVICE_NAME?.trim() || SERVICE_NAME;

  const metricReaders: IMetricReader[] = [];

  if (enableMetricsEndpoint) {
    const prometheusExporter = new PrometheusExporter({ preventServerStart: true });
    setPrometheusExporter(prometheusExporter);
    metricReaders.push(prometheusExporter);
  }

  if (otelEnabled && otlpEndpoint) {
    metricReaders.push(
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: normalizeOtlpUrl(otlpEndpoint, "/v1/metrics"),
        }),
        exportIntervalMillis: 15_000,
      }),
    );
  }

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
      [ATTR_SERVICE_VERSION]: process.env.npm_package_version ?? SERVICE_VERSION,
      [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: nodeEnv,
    }),
    ...(otelEnabled && otlpEndpoint
      ? {
          traceExporter: new OTLPTraceExporter({
            url: normalizeOtlpUrl(otlpEndpoint, "/v1/traces"),
          }),
          logRecordProcessors: [
            new BatchLogRecordProcessor({
              exporter: new OTLPLogExporter({
                url: normalizeOtlpUrl(otlpEndpoint, "/v1/logs"),
              }),
            }),
          ],
        }
      : {}),
    metricReaders,
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => {
          const path = (req.url ?? "").split("?")[0] ?? "";
          return UNMONITORED_PATHS.has(path);
        },
      }),
      new ExpressInstrumentation(),
      new NestInstrumentation(),
      new PgInstrumentation(),
      new PinoInstrumentation(),
      new RuntimeNodeInstrumentation(),
      new UndiciInstrumentation(),
    ],
  });

  sdk.start();

  const shutdown = (): void => {
    void sdk.shutdown().catch(() => {
      // Silencia erro de flush durante encerramento forçado do processo.
    });
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}
