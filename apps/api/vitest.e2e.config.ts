import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";
import { resolveTestDatabaseUrl } from "./test/helpers/test-db.js";

const testDatabaseUrl = resolveTestDatabaseUrl();

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    include: ["test/**/*.e2e-spec.ts"],
    fileParallelism: false,
    globalSetup: ["./test/setup/e2e-global-setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      CORS_ORIGINS: "http://localhost:3000",
      ENABLE_DOCS: "true",
      ENABLE_METRICS_ENDPOINT: "false",
      WEB_APP_URL: "http://localhost:3000",
      PUBLIC_API_URL: "http://localhost:3001",
      AUTH_SECRET: "test-auth-secret-com-pelo-menos-32-caracteres",
      AUTH_ACCESS_TTL_SECONDS: "3600",
      AUTH_REFRESH_TTL_SECONDS: "7200",
    },
  },
  plugins: [
    swc.vite({
      module: { type: "es6" },
    }),
  ],
});
