import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureTestDatabaseExists, resolveTestDatabaseUrl } from "../helpers/test-db.js";

const require = createRequire(import.meta.url);

export default async function setup(): Promise<void> {
  if (process.env.RUN_DB_E2E !== "true") {
    return;
  }

  const testDatabaseUrl = resolveTestDatabaseUrl();
  await ensureTestDatabaseExists(testDatabaseUrl);

  const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const prismaPkgPath = require.resolve("prisma/package.json");
  const prismaCliPath = path.join(path.dirname(prismaPkgPath), "build/index.js");

  execFileSync(process.execPath, [prismaCliPath, "migrate", "deploy"], {
    cwd: apiRoot,
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
    },
    stdio: "inherit",
  });
}
