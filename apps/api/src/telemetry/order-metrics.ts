import { observeDuration } from "./duration.js";
import { getMeter, withSpan } from "./telemetry.js";

export type OrderOperation = "list" | "get" | "create" | "advance" | "cancel";

const orderOperationCount = getMeter().createCounter("orders.operation.count", {
  description: "Total de operações executadas no domínio de pedidos",
});

const orderOperationDuration = getMeter().createHistogram("orders.operation.duration", {
  description: "Duração das operações de pedidos em segundos",
  unit: "s",
});

/** Envolve um caso de uso de pedidos em um span e registra contagem e duração. */
export function traceOrderOperation<T>(
  operation: OrderOperation,
  spanName: string,
  fn: () => Promise<T>,
): Promise<T> {
  const labels = { "orders.operation": operation };

  return observeDuration(
    () => withSpan(spanName, labels, fn),
    (elapsedSeconds, status) => {
      orderOperationCount.add(1, { ...labels, status });
      orderOperationDuration.record(elapsedSeconds, { ...labels, status });
    },
  );
}
