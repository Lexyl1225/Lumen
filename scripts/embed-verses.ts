/**
 * Embeds verse rows for semantic search and cross-references.
 * Idempotent, batched, and resumable: each run only picks up verses with no
 * embedding (or one from a different model), so it can be stopped and re-run.
 * Never runs on the request path.
 *
 *   npm run bible:embed                          # every enabled translation
 *   npm run bible:embed -- --translation=kjv
 *   npm run bible:embed -- --translation=kjv --batch=128 --max=5000
 *   npm run bible:embed -- --batch=50 --rpm=90   # stay under a texts-per-minute quota (e.g. Gemini free tier: 100)
 *
 * Requires AI_API_KEY / AI_BASE_URL / AI_EMBED_MODEL. The dataset carries no
 * section headings, so only verse text is embedded.
 */
import "dotenv/config";
import OpenAI from "openai";
import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { EMBEDDING_DIMENSIONS, translation, verse } from "../src/db/schema";
import { connect } from "./lib/db";

function arg(name: string): string | undefined {
  return process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number }).status;
      const retryable = status == null || status === 429 || status >= 500;
      if (!retryable || attempt >= 6) throw err;
      const wait = Math.min(60_000, 1000 * 2 ** attempt);
      console.warn(`\n  ${label}: ${status ?? "network"} error, retrying in ${wait / 1000}s`);
      await sleep(wait);
    }
  }
}

async function main() {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) throw new Error("AI_API_KEY is not set; embeddings need an OpenAI-compatible endpoint.");
  const model = process.env.AI_EMBED_MODEL || "text-embedding-3-small";
  const dimensions = Number(process.env.AI_EMBED_DIMENSIONS || EMBEDDING_DIMENSIONS);
  if (dimensions !== EMBEDDING_DIMENSIONS) {
    throw new Error(`AI_EMBED_DIMENSIONS=${dimensions} but the verse.embedding column is vector(${EMBEDDING_DIMENSIONS}).`);
  }
  const batchSize = Number(arg("batch") ?? 96);
  /** Max texts embedded per minute (each input counts toward most providers' quotas). 0 = unpaced. */
  const rpm = Number(arg("rpm") ?? 0);
  const max = Number(arg("max") ?? Number.POSITIVE_INFINITY);
  const ai = new OpenAI({ apiKey, baseURL: process.env.AI_BASE_URL || undefined, maxRetries: 0, timeout: 120_000 });

  const { db, close } = connect();
  try {
    const only = arg("translation");
    const slugs = only
      ? [only]
      : (await db.select({ slug: translation.slug }).from(translation).where(eq(translation.enabled, true))).map((t) => t.slug);

    let done = 0;
    for (const slug of slugs) {
      const pending = and(eq(verse.translationId, slug), or(isNull(verse.embedding), ne(verse.embeddingModel, model)));
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(verse).where(pending);
      console.log(`${slug}: ${n} verses to embed with ${model}`);

      while (done < max) {
        const rows = await db
          .select({ id: verse.id, text: verse.text })
          .from(verse)
          .where(pending)
          .orderBy(asc(verse.bookId), asc(verse.chapter), asc(verse.number))
          .limit(Math.min(batchSize, max - done));
        if (!rows.length) break;

        const batchStarted = Date.now();
        const res = await withRetry(
          () => ai.embeddings.create({ model, input: rows.map((r) => r.text), dimensions }),
          `${slug} batch`,
        );
        const vectors = res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
        if (vectors.length !== rows.length || vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)) {
          throw new Error("Embedding response did not match the batch (count or dimensions).");
        }

        const values = sql.join(
          rows.map((r, i) => sql`(${r.id}, ${JSON.stringify(vectors[i])})`),
          sql`, `,
        );
        await db.execute(sql`
          update ${verse} set embedding = v.e::vector, embedding_model = ${model}
          from (values ${values}) as v(id, e)
          where ${verse.id} = v.id
        `);
        done += rows.length;
        if (rpm > 0) {
          const minMs = (rows.length / rpm) * 60_000;
          const wait = minMs - (Date.now() - batchStarted);
          if (wait > 0) await sleep(wait);
        }
        process.stdout.write(`\r  ${slug}: ${done} embedded this run`);
      }
      process.stdout.write("\n");
    }
    console.log(`✓ ${done} verses embedded`);
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(`\n${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
