/**
 * Database handle for CLI scripts. Scripts cannot import src/db/client.ts
 * because it is marked server-only.
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../../src/db/schema";

export function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
  const sql = postgres(url, { max: Number(process.env.DATABASE_POOL_MAX ?? 4), onnotice: () => {} });
  const db = drizzle(sql, { schema });
  return { sql, db, close: () => sql.end({ timeout: 5 }) };
}
