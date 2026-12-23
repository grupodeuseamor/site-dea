import { getMeter } from "./telemetry.js";

export type CatalogEntity = "product" | "product_size" | "product_image" | "tag" | "store_settings";

export type CatalogOperation =
  | "list"
  | "get"
  | "create"
  | "update"
  | "delete"
  | "reorder"
  | "replace_tags";

const catalogOperationCount = getMeter().createCounter("catalog.operation.count", {
  description: "Total de operações executadas no domínio de catálogo",
});

const catalogOperationDuration = getMeter().createHistogram("catalog.operation.duration", {
  description: "Duração das operações de catálogo em segundos",
  unit: "s",
});

const dbHealthcheckDuration = getMeter().createHistogram("db.healthcheck.duration", {
  description: "Duração do ping de saúde no PostgreSQL em segundos",
  unit: "s",
});

export async function observeCatalogOperation<T>(
  entity: CatalogEntity,
  operation: CatalogOperation,
  fn: () => Promise<T>,
): Promise<T> {
  const startedAt = process.hrtime.bigint();
  let status: "ok" | "error" = "ok";

  try {
    return await fn();
  } catch (error) {
    status = "error";
    throw error;
  } finally {
    const elapsedSeconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
    const attributes = {
      "catalog.entity": entity,
      "catalog.operation": operation,
      status,
    };
    catalogOperationCount.add(1, attributes);
    catalogOperationDuration.record(elapsedSeconds, attributes);
  }
}

export function recordDbHealthcheckDuration(elapsedSeconds: number, status: "ok" | "error"): void {
  dbHealthcheckDuration.record(elapsedSeconds, { status });
}
