import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Server-only Postgres client (Node.js runtime; never the Edge runtime).
 * Reused across hot reloads in development.
 */
const globalForDb = globalThis as unknown as { __lumenSql?: ReturnType<typeof postgres> };

function createSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idle_timeout: 30,
    prepare: true,
  });
}

export const sql = globalForDb.__lumenSql ?? createSql();
if (process.env.NODE_ENV !== "production") globalForDb.__lumenSql = sql;

export const db = drizzle(sql, { schema });
export type Db = typeof db;
