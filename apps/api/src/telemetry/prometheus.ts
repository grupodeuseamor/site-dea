import type { PrometheusExporter } from "@opentelemetry/exporter-prometheus";

const KEY = Symbol.for("dea.api.prometheusExporter");

type GlobalWithPrometheus = typeof globalThis & {
  [KEY]?: PrometheusExporter;
};

export function setPrometheusExporter(exporter: PrometheusExporter): void {
  (globalThis as GlobalWithPrometheus)[KEY] = exporter;
}

export function getPrometheusExporter(): PrometheusExporter | undefined {
  return (globalThis as GlobalWithPrometheus)[KEY];
}
