/** Identidade do serviço nos traces, métricas, logs e no OpenAPI. */
export const SERVICE_NAME = "dea-api";
export const SERVICE_VERSION = "0.1.0";

/** Rotas de infraestrutura que ficam fora de logs, traces e métricas HTTP. */
export const UNMONITORED_PATHS: ReadonlySet<string> = new Set([
  "/health/live",
  "/health/ready",
  "/metrics",
]);
