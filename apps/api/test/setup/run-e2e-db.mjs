import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const vitestPkgPath = require.resolve("vitest/package.json");
const vitestCliPath = path.join(path.dirname(vitestPkgPath), "vitest.mjs");

const result = spawnSync(
  process.execPath,
  [vitestCliPath, "run", "--config", "vitest.e2e.config.ts"],
  {
    cwd: apiRoot,
    env: {
      ...process.env,
      RUN_DB_E2E: "true",
    },
    stdio: "inherit",
  },
);

process.exit(result.status ?? 1);
