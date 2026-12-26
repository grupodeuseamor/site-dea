import { getMeter } from "./telemetry.js";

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

export async function observeAuthOperation<T>(
  provider: AuthMetricProvider,
  operation: AuthOperation,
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
      "auth.provider": provider,
      "auth.operation": operation,
      status,
    };
    authOperationCount.add(1, attributes);
    authOperationDuration.record(elapsedSeconds, attributes);
  }
}
