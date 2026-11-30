/**
 * OPTIONAL local development database — not for production.
 *
 * Runs PGlite (Postgres compiled to WASM) with the official pgvector extension
 * and exposes it on the Postgres wire protocol, for machines without a local
 * PostgreSQL 16 install. Data persists in ./.pglite.
 *
 *   npm run db:dev            # listens on 127.0.0.1:5432
 *   PORT=54329 npm run db:dev
 *
 * Set DATABASE_POOL_MAX=1 while using it. Production uses PostgreSQL 16 + pgvector.
 */
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

async function main() {
  const port = Number(process.env.PORT ?? 5432);
  const db = await PGlite.create({ dataDir: "./.pglite", extensions: { vector } });
  await db.exec("CREATE EXTENSION IF NOT EXISTS vector;");
  // PGlite multiplexes clients over one database. A client that exits without closing its
  // connection can hold a slot until restart, so leave generous headroom.
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 64 });
  await server.start();
  console.log(`PGlite dev database on postgres://postgres:postgres@127.0.0.1:${port}/postgres`);

  const shutdown = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
