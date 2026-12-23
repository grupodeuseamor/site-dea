import { z } from "zod";

const booleanEnv = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === "true"));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z
      .string()
      .min(1)
      .refine(
        (value) => value.startsWith("postgresql://") || value.startsWith("postgres://"),
        "DATABASE_URL deve começar com postgresql:// ou postgres://",
      ),
    CORS_ORIGINS: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? "")
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    ENABLE_DOCS: booleanEnv,
    ENABLE_METRICS_ENDPOINT: booleanEnv,
    RATE_LIMIT_TTL_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_LIMIT: z.coerce.number().int().positive().default(100),
    OTEL_SERVICE_NAME: z.string().min(1).default("dea-api"),
    OTEL_ENABLED: booleanEnv,
    OTEL_EXPORTER_OTLP_ENDPOINT: z.url().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production" && data.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "CORS_ORIGINS é obrigatório quando NODE_ENV=production",
      });
    }
  })
  .transform((data) => ({
    ...data,
    CORS_ORIGINS: data.CORS_ORIGINS.length > 0 ? data.CORS_ORIGINS : ["http://localhost:3000"],
    ENABLE_DOCS: data.ENABLE_DOCS ?? data.NODE_ENV !== "production",
    ENABLE_METRICS_ENDPOINT: data.ENABLE_METRICS_ENDPOINT ?? data.NODE_ENV !== "production",
    OTEL_ENABLED: data.OTEL_ENABLED ?? Boolean(data.OTEL_EXPORTER_OTLP_ENDPOINT),
  }));

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Configuração de ambiente inválida:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
