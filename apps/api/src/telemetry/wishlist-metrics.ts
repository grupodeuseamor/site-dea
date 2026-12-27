import { observeDuration } from "./duration.js";
import { getMeter, withSpan } from "./telemetry.js";

export type WishlistOperation = "list" | "save" | "remove" | "demand";

const wishlistOperationCount = getMeter().createCounter("wishlist.operation.count", {
  description: "Total de operações executadas na lista de interesse",
});

const wishlistOperationDuration = getMeter().createHistogram("wishlist.operation.duration", {
  description: "Duração das operações da lista de interesse em segundos",
  unit: "s",
});

/** Envolve um caso de uso da lista de interesse em um span e registra contagem e duração. */
export function traceWishlistOperation<T>(
  operation: WishlistOperation,
  spanName: string,
  fn: () => Promise<T>,
): Promise<T> {
  const labels = { "wishlist.operation": operation };

  return observeDuration(
    () => withSpan(spanName, labels, fn),
    (elapsedSeconds, status) => {
      wishlistOperationCount.add(1, { ...labels, status });
      wishlistOperationDuration.record(elapsedSeconds, { ...labels, status });
    },
  );
}
