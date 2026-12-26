import { z } from "zod";
import { SERVICE_NAME } from "../telemetry/service-info.js";

const booleanEnv = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === "true"));

const optionalNonEmpty = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    PUBLIC_API_URL: z
      .string()
      .optional()
      .transform((value) => {
        const trimmed = value?.trim();
        return trimmed && trimmed.length > 0 ? trimmed.replace(/\/+$/, "") : undefined;
      }),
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
    WEB_APP_URL: optionalNonEmpty,
    AUTH_SECRET: optionalNonEmpty,
    AUTH_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(86_400),
    AUTH_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604_800),
    GOOGLE_CLIENT_ID: optionalNonEmpty,
    GOOGLE_CLIENT_SECRET: optionalNonEmpty,
    S3_ENDPOINT: optionalNonEmpty,
    S3_REGION: z.string().trim().min(1).default("auto"),
    S3_BUCKET: optionalNonEmpty,
    S3_BUCKET_PREFIX: z
      .string()
      .optional()
      .transform((value) => {
        const cleaned = value?.trim().replace(/^\/+|\/+$/g, "");
        return cleaned && cleaned.length > 0 ? cleaned : undefined;
      }),
    S3_ACCESS_KEY_ID: optionalNonEmpty,
    S3_SECRET_ACCESS_KEY: optionalNonEmpty,
    OTEL_SERVICE_NAME: z.string().min(1).default(SERVICE_NAME),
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

    if (data.WEB_APP_URL && !/^https?:\/\//.test(data.WEB_APP_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["WEB_APP_URL"],
        message: "WEB_APP_URL deve começar com http:// ou https://",
      });
    }

    if (data.AUTH_SECRET && data.AUTH_SECRET.length < 32) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_SECRET"],
        message: "AUTH_SECRET deve ter ao menos 32 caracteres",
      });
    }

    const hasGoogleClientId = Boolean(data.GOOGLE_CLIENT_ID);
    const hasGoogleClientSecret = Boolean(data.GOOGLE_CLIENT_SECRET);
    if (hasGoogleClientId !== hasGoogleClientSecret) {
      ctx.addIssue({
        code: "custom",
        path: [hasGoogleClientId ? "GOOGLE_CLIENT_SECRET" : "GOOGLE_CLIENT_ID"],
        message: "GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET devem ser definidos juntos",
      });
    }

    if ((hasGoogleClientId || hasGoogleClientSecret) && !data.AUTH_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_SECRET"],
        message: "AUTH_SECRET é obrigatório quando um provedor OAuth está configurado",
      });
    }

    const s3Fields = [
      data.S3_ENDPOINT,
      data.S3_BUCKET,
      data.S3_ACCESS_KEY_ID,
      data.S3_SECRET_ACCESS_KEY,
    ];
    const configuredCount = s3Fields.filter(Boolean).length;
    if (configuredCount > 0 && configuredCount < s3Fields.length) {
      ctx.addIssue({
        code: "custom",
        path: ["S3_BUCKET"],
        message:
          "Configuração S3 incompleta: defina S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID e S3_SECRET_ACCESS_KEY juntos.",
      });
    }

    if (data.S3_ENDPOINT && !/^https?:\/\//.test(data.S3_ENDPOINT)) {
      ctx.addIssue({
        code: "custom",
        path: ["S3_ENDPOINT"],
        message: "S3_ENDPOINT deve começar com http:// ou https://",
      });
    }

    if (
      data.S3_BUCKET_PREFIX &&
      (!/^[a-zA-Z0-9/_-]+$/.test(data.S3_BUCKET_PREFIX) ||
        data.S3_BUCKET_PREFIX.includes("..") ||
        data.S3_BUCKET_PREFIX.includes("//"))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["S3_BUCKET_PREFIX"],
        message: "S3_BUCKET_PREFIX deve conter apenas letras, números, '-', '_' ou '/' (sem '..').",
      });
    }

    if (data.PUBLIC_API_URL && !/^https?:\/\//.test(data.PUBLIC_API_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["PUBLIC_API_URL"],
        message: "PUBLIC_API_URL deve começar com http:// ou https://",
      });
    }
  })
  .transform((data) => ({
    ...data,
    PUBLIC_API_URL: data.PUBLIC_API_URL ?? `http://localhost:${data.PORT}`,
    CORS_ORIGINS: data.CORS_ORIGINS.length > 0 ? data.CORS_ORIGINS : ["http://localhost:3000"],
    WEB_APP_URL: (data.WEB_APP_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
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
