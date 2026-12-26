import { observeDuration } from "./duration.js";
import { getMeter, withSpan } from "./telemetry.js";

export type AuthMetricProvider = "google" | "microsoft" | "session";

export type AuthOperation =
  | "login_start"
  | "callback"
  | "refresh"
  | "logout"
  | "me"
  | "profile_update";

const authOperationCount = getMeter().createCounter("auth.operation.count", {
  description: "Total de operações do domínio de autenticação",
});

const authOperationDuration = getMeter().createHistogram("auth.operation.duration", {
  description: "Duração das operações de autenticação em segundos",
  unit: "s",
});

/** Envolve um caso de uso de autenticação em um span e registra contagem e duração. */
export function traceAuthOperation<T>(
  provider: AuthMetricProvider,
  operation: AuthOperation,
  spanName: string,
  fn: () => Promise<T>,
): Promise<T> {
  const labels = { "auth.provider": provider, "auth.operation": operation };

  return observeDuration(
    () => withSpan(spanName, labels, fn),
    (elapsedSeconds, status) => {
      authOperationCount.add(1, { ...labels, status });
      authOperationDuration.record(elapsedSeconds, { ...labels, status });
    },
  );
}
