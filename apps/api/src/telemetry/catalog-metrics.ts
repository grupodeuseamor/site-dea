import type { Attributes } from "@opentelemetry/api";
import { observeDuration } from "./duration.js";
import { getMeter, withSpan } from "./telemetry.js";

export type CatalogEntity = "product" | "tag" | "store_settings";

export type CatalogOperation = "list" | "get" | "create" | "update" | "delete";

const catalogOperationCount = getMeter().createCounter("catalog.operation.count", {
  description: "Total de operações executadas no domínio de catálogo",
});

const catalogOperationDuration = getMeter().createHistogram("catalog.operation.duration", {
  description: "Duração das operações de catálogo em segundos",
  unit: "s",
});

/** Envolve um caso de uso do catálogo em um span e registra contagem e duração. */
export function traceCatalogOperation<T>(
  entity: CatalogEntity,
  operation: CatalogOperation,
  spanName: string,
  fn: () => Promise<T>,
  spanAttributes: Attributes = {},
): Promise<T> {
  const labels = { "catalog.entity": entity, "catalog.operation": operation };

  return observeDuration(
    () => withSpan(spanName, { ...labels, ...spanAttributes }, fn),
    (elapsedSeconds, status) => {
      catalogOperationCount.add(1, { ...labels, status });
      catalogOperationDuration.record(elapsedSeconds, { ...labels, status });
    },
  );
}
