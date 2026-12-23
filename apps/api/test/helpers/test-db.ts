import pg from "pg";
import type { PrismaClient } from "../../src/generated/prisma/client.js";

export const DEFAULT_TEST_DATABASE_URL =
  "postgresql://dea:dea@localhost:5432/dea_test?schema=public";

const SAFE_TEST_DB_NAME = /^[a-zA-Z0-9_]+_test$/;
const SAFE_SCHEMA_NAME = /^[a-zA-Z0-9_]+$/;

function parsePostgresUrl(rawUrl: string): URL {
  if (!rawUrl.startsWith("postgresql://") && !rawUrl.startsWith("postgres://")) {
    throw new Error("TEST_DATABASE_URL deve começar com postgresql:// ou postgres://");
  }
  return new URL(rawUrl);
}

export function extractDatabaseName(rawUrl: string): string {
  const url = parsePostgresUrl(rawUrl);
  return decodeURIComponent(url.pathname.replace(/^\/+/, ""));
}

export function assertSafeTestDatabaseUrl(rawUrl: string): string {
  const dbName = extractDatabaseName(rawUrl);
  if (!SAFE_TEST_DB_NAME.test(dbName)) {
    throw new Error(
      `Banco de teste inseguro ("${dbName}"). Para evitar perda de dados, use um database terminado em "_test" (ex.: dea_test) em TEST_DATABASE_URL.`,
    );
  }
  return rawUrl;
}

export function resolveTestDatabaseUrl(): string {
  const rawUrl = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;
  return assertSafeTestDatabaseUrl(rawUrl);
}

function getMaintenanceDatabaseUrl(testUrl: string): string {
  const url = parsePostgresUrl(testUrl);
  url.pathname = "/postgres";
  url.searchParams.delete("schema");
  return url.toString();
}

export async function ensureTestDatabaseExists(testUrl: string): Promise<void> {
  assertSafeTestDatabaseUrl(testUrl);
  const dbName = extractDatabaseName(testUrl);

  const client = new pg.Client({
    connectionString: getMaintenanceDatabaseUrl(testUrl),
  });

  await client.connect();
  try {
    const result = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (result.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await client.end();
  }
}

export async function resetTestDatabase(prisma: PrismaClient): Promise<void> {
  const [{ db, schema } = { db: "", schema: "" }] = await prisma.$queryRaw<
    Array<{ db: string; schema: string }>
  >`SELECT current_database() AS db, current_schema() AS schema`;

  if (!SAFE_TEST_DB_NAME.test(db)) {
    throw new Error(
      `Operação abortada: current_database() retornou "${db}", que não termina em "_test".`,
    );
  }

  if (!SAFE_SCHEMA_NAME.test(schema)) {
    throw new Error(`Nome de schema inesperado: "${schema}".`);
  }

  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = ${schema}
      AND tablename <> '_prisma_migrations'
  `;

  if (tables.length === 0) {
    return;
  }

  const qualifiedTables = tables
    .filter((row) => SAFE_SCHEMA_NAME.test(row.tablename))
    .map((row) => `"${schema}"."${row.tablename}"`)
    .join(", ");

  if (qualifiedTables.length === 0) {
    return;
  }

  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${qualifiedTables} RESTART IDENTITY CASCADE`);
}
