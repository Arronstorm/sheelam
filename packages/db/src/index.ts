import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export * from "./schema";
export { schema };
export { and, asc, count, countDistinct, desc, eq, exists, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, max, ne, or, sql } from "drizzle-orm";

/**
 * Both drivers expose the same query-builder API, so the app is typed against
 * the postgres-js flavour regardless of which one is used at runtime.
 */
export type DB = PostgresJsDatabase<typeof schema>;

const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));

/**
 * DATABASE_URL set   -> real PostgreSQL (e.g. Neon/Supabase in production)
 * DATABASE_URL empty -> embedded PGlite stored on disk (zero-setup local dev)
 */
export async function createDb(opts: { url?: string; dataDir?: string } = {}): Promise<DB> {
  if (opts.url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const db = drizzle(postgres(opts.url), { schema });
    await migrate(db, { migrationsFolder });
    return db;
  }

  const dataDir = opts.dataDir ?? path.resolve(process.cwd(), ".data/pglite");
  if (dataDir !== "memory://") mkdirSync(dataDir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const db = drizzle(new PGlite(dataDir), { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as DB;
}
