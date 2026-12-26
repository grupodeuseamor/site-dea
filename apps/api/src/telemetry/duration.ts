export type OperationStatus = "ok" | "error";

/** Segundos decorridos desde uma marca de `process.hrtime.bigint()`. */
export function elapsedSecondsSince(startedAt: bigint): number {
  return Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;
}

/** Executa `fn` e informa a duração e o status ao terminar, com sucesso ou erro. */
export async function observeDuration<T>(
  fn: () => Promise<T>,
  record: (elapsedSeconds: number, status: OperationStatus) => void,
): Promise<T> {
  const startedAt = process.hrtime.bigint();
  let status: OperationStatus = "ok";

  try {
    return await fn();
  } catch (error) {
    status = "error";
    throw error;
  } finally {
    record(elapsedSecondsSince(startedAt), status);
  }
}
