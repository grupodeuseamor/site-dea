import type { OperationStatus } from "./duration.js";
import { getMeter } from "./telemetry.js";

const dbHealthcheckDuration = getMeter().createHistogram("db.healthcheck.duration", {
  description: "Duração do ping de saúde no PostgreSQL em segundos",
  unit: "s",
});

export function recordDbHealthcheckDuration(elapsedSeconds: number, status: OperationStatus): void {
  dbHealthcheckDuration.record(elapsedSeconds, { status });
}
