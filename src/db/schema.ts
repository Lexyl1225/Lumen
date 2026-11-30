/**
 * Drizzle schema. Real foreign keys everywhere; every user-owned row cascades
 * on user deletion so "delete account" removes it.
 *
 * The verse primary key is the string {translation}:{osis}:{chapter}:{verse}.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

/** Must match the dimensions the embedding model returns (AI_EMBED_DIMENSIONS). */
export const EMBEDDING_DIMENSIONS = 1536;

const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/* ───────────────────────── Better Auth ───────────────────────── */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Better Auth's database-backed rate limiter (auth routes). */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ───────────────────────── Profile ───────────────────────── */

export const roleEnum = pgEnum("role", ["reader", "editor", "admin"]);
export const traditionEnum = pgEnum("tradition", ["textual", "protestant", "catholic"]);

export interface ReaderPrefs {
  theme: "paper" | "sepia" | "night";
  fontSize: number;
  lineHeight: number;
  measure: number;
}

export const userProfile = pgTable("user_profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull().default("reader"),
  timezone: text("timezone").notNull().default("Asia/Manila"),
  tradition: traditionEnum("tradition").notNull().default("textual"),
  uiLanguage: text("ui_language").notNull().default("en"),
  prefs: jsonb("prefs").$type<ReaderPrefs>(),
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  ...timestamps,
});

/* ───────────────────────── Corpus ───────────────────────── */

export const canonEnum = pgEnum("canon", ["protestant", "catholic"]);
export const testamentEnum = pgEnum("testament", ["OT", "NT", "DC"]);

export const translation = pgTable("translation", {
  slug: text("slug").primaryKey(),
  shortName: text("short_name").notNull(),
  name: text("name").notNull(),
  language: text("language").notNull().default("en"),
  license: text("license").notNull(),
  licenseNote: text("license_note"),
  year: integer("year").notNull(),
  sourceUrl: text("source_url").notNull(),
  canon: canonEnum("canon").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  verseCount: integer("verse_count").notNull().default(0),
  importedAt: timestamp("imported_at", { withTimezone: true }),
});

export const book = pgTable(
  "book",
  {
    id: serial("id").primaryKey(),
    translationId: text("translation_id")
      .notNull()
      .references(() => translation.slug, { onDelete: "cascade" }),
    osis: text("osis").notNull(),
    name: text("name").notNull(),
    testament: testamentEnum("testament").notNull(),
    position: integer("position").notNull(),
    chapterCount: integer("chapter_count").notNull(),
    /** Verse count per chapter; the reference parser's chapter map. */
    verseCounts: integer("verse_counts").array().notNull(),
  },
  (t) => [uniqueIndex("book_translation_osis_uq").on(t.translationId, t.osis)],
);

export const verse = pgTable(
  "verse",
  {
    /** "{translation}:{osis}:{chapter}:{verse}" */
    id: text("id").primaryKey(),
    translationId: text("translation_id")
      .notNull()
      .references(() => translation.slug, { onDelete: "cascade" }),
    bookId: integer("book_id")
      .notNull()
      .references(() => book.id, { onDelete: "cascade" }),
    osis: text("osis").notNull(),
    chapter: integer("chapter").notNull(),
    number: integer("number").notNull(),
    text: text("text").notNull(),
    tsv: tsvector("tsv").generatedAlwaysAs(sql`to_tsvector('english', "text")`),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    embeddingModel: text("embedding_model"),
  },
  (t) => [
    uniqueIndex("verse_ref_uq").on(t.translationId, t.osis, t.chapter, t.number),
    index("verse_tsv_idx").using("gin", t.tsv),
    index("verse_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

/* ───────────────────────── Reading ───────────────────────── */

export const readingPosition = pgTable("reading_position", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  translationId: text("translation_id")
    .notNull()
    .references(() => translation.slug, { onDelete: "cascade" }),
  osis: text("osis").notNull(),
  chapter: integer("chapter").notNull(),
  verse: integer("verse").notNull().default(1),
  /** Fraction of the chapter scrolled, 0..1. */
  scroll: real("scroll").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const chapterProgress = pgTable(
  "chapter_progress",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    translationId: text("translation_id")
      .notNull()
      .references(() => translation.slug, { onDelete: "cascade" }),
    osis: text("osis").notNull(),
    chapter: integer("chapter").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Append-only completion log: one row per chapter per local day (enforced in the action).
  // Progress counts distinct chapters; streaks count distinct local dates.
  (t) => [
    index("chapter_progress_user_chapter_idx").on(t.userId, t.translationId, t.osis, t.chapter),
    index("chapter_progress_user_time_idx").on(t.userId, t.completedAt),
  ],
);

export const readingSession = pgTable(
  "reading_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastBeatAt: timestamp("last_beat_at", { withTimezone: true }).notNull().defaultNow(),
    /** Seconds the document was visible; capped at 7200 per session. */
    visibleSeconds: integer("visible_seconds").notNull().default(0),
    translationId: text("translation_id")
      .notNull()
      .references(() => translation.slug, { onDelete: "cascade" }),
    osis: text("osis").notNull(),
    chapter: integer("chapter").notNull(),
  },
  (t) => [index("reading_session_user_time_idx").on(t.userId, t.startedAt)],
);

export const highlightColorEnum = pgEnum("highlight_color", ["amber", "sage", "sky", "rose"]);

export const highlight = pgTable(
  "highlight",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    verseId: text("verse_id")
      .notNull()
      .references(() => verse.id, { onDelete: "cascade" }),
    color: highlightColorEnum("color").notNull().default("amber"),
    note: text("note"),
    ...timestamps,
  },
  (t) => [uniqueIndex("highlight_user_verse_uq").on(t.userId, t.verseId)],
);

export const note = pgTable(
  "note",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    translationId: text("translation_id")
      .notNull()
      .references(() => translation.slug, { onDelete: "cascade" }),
    osis: text("osis").notNull(),
    chapter: integer("chapter").notNull(),
    verseStart: integer("verse_start").notNull(),
    verseEnd: integer("verse_end").notNull(),
    /** Private markdown. Rendered only through the sanitizer. */
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("note_user_chapter_idx").on(t.userId, t.translationId, t.osis, t.chapter)],
);

export const bookmark = pgTable(
  "bookmark",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    verseId: text("verse_id")
      .notNull()
      .references(() => verse.id, { onDelete: "cascade" }),
    label: text("label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("bookmark_user_verse_uq").on(t.userId, t.verseId)],
);

/* ───────────────────────── Plans ───────────────────────── */

export const planKindEnum = pgEnum("plan_kind", ["canonical", "chronological", "yearly", "custom"]);

export const plan = pgTable("plan", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  kind: planKindEnum("kind").notNull().default("custom"),
  dayCount: integer("day_count").notNull(),
  published: boolean("published").notNull().default(true),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  ...timestamps,
});

export const planDay = pgTable(
  "plan_day",
  {
    id: serial("id").primaryKey(),
    planId: integer("plan_id")
      .notNull()
      .references(() => plan.id, { onDelete: "cascade" }),
    /** 1-based day number. A day may have several rows (e.g. OT + NT + Psalm). */
    dayIndex: integer("day_index").notNull(),
    osis: text("osis").notNull(),
    chapterStart: integer("chapter_start").notNull(),
    chapterEnd: integer("chapter_end").notNull(),
  },
  (t) => [index("plan_day_plan_idx").on(t.planId, t.dayIndex)],
);

export const planEnrollment = pgTable(
  "plan_enrollment",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    planId: integer("plan_id")
      .notNull()
      .references(() => plan.id, { onDelete: "cascade" }),
    /** Local date (user timezone) of day 1. */
    startedOn: date("started_on").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("plan_enrollment_one_active_uq").on(t.userId).where(sql`${t.active}`)],
);

/* ───────────────────────── Chat ───────────────────────── */

export const chatModeEnum = pgEnum("chat_mode", ["explain", "understand", "ask"]);
export const chatRoleEnum = pgEnum("chat_role", ["user", "assistant"]);

export const chatThread = pgTable(
  "chat_thread",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    translationId: text("translation_id").references(() => translation.slug, { onDelete: "set null" }),
    flagged: boolean("flagged").notNull().default(false),
    flagReason: text("flag_reason"),
    reportedAt: timestamp("reported_at", { withTimezone: true }),
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    hiddenBy: text("hidden_by").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("chat_thread_user_idx").on(t.userId, t.updatedAt)],
);

export interface RetrievedChunkRecord {
  id: string;
  source: "pin" | "context" | "ref" | "fts" | "vector" | "crossref";
}

export const chatMessage = pgTable(
  "chat_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => chatThread.id, { onDelete: "cascade" }),
    role: chatRoleEnum("role").notNull(),
    content: text("content").notNull(),
    mode: chatModeEnum("mode").notNull(),
    /** Pinned selection, e.g. "kjv:John:3:16" or "kjv:John:3:16-18". */
    pinRef: text("pin_ref"),
    retrieval: jsonb("retrieval").$type<RetrievedChunkRecord[]>(),
    citations: jsonb("citations").$type<string[]>(),
    flagged: boolean("flagged").notNull().default(false),
    promptVersion: integer("prompt_version"),
    model: text("model"),
    tokensIn: integer("tokens_in"),
    tokensOut: integer("tokens_out"),
    cached: boolean("cached").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("chat_message_thread_idx").on(t.threadId, t.createdAt)],
);

export const explanationCache = pgTable(
  "explanation_cache",
  {
    id: serial("id").primaryKey(),
    translationId: text("translation_id")
      .notNull()
      .references(() => translation.slug, { onDelete: "cascade" }),
    startRef: text("start_ref").notNull(),
    endRef: text("end_ref").notNull(),
    mode: chatModeEnum("mode").notNull(),
    tradition: traditionEnum("tradition").notNull(),
    uiLanguage: text("ui_language").notNull(),
    promptVersion: integer("prompt_version").notNull(),
    content: text("content").notNull(),
    citations: jsonb("citations").$type<string[]>().notNull(),
    retrieval: jsonb("retrieval").$type<RetrievedChunkRecord[]>().notNull(),
    model: text("model").notNull(),
    hits: integer("hits").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("explanation_cache_key_uq").on(
      t.translationId,
      t.startRef,
      t.endRef,
      t.mode,
      t.tradition,
      t.uiLanguage,
      t.promptVersion,
    ),
  ],
);

/* ───────────────────────── Operations ───────────────────────── */

export const promptVersion = pgTable("prompt_version", {
  id: serial("id").primaryKey(),
  version: integer("version").notNull().unique(),
  systemPrompt: text("system_prompt").notNull(),
  model: text("model").notNull(),
  temperature: real("temperature").notNull().default(0.2),
  note: text("note"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appSetting = pgTable("app_setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_time_idx").on(t.createdAt)],
);

export const aiUsageStatusEnum = pgEnum("ai_usage_status", ["ok", "cached", "error", "refused", "crisis", "rate_limited"]);

/** Usage analytics and the AI rate limiter's ledger. Never stores prompt text. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    ipHash: text("ip_hash").notNull(),
    kind: text("kind").notNull(),
    mode: chatModeEnum("mode"),
    status: aiUsageStatusEnum("status").notNull(),
    model: text("model"),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    latencyMs: integer("latency_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ai_usage_user_time_idx").on(t.userId, t.createdAt),
    index("ai_usage_ip_time_idx").on(t.ipHash, t.createdAt),
    index("ai_usage_time_idx").on(t.createdAt),
  ],
);

export type Role = (typeof roleEnum.enumValues)[number];
export type Tradition = (typeof traditionEnum.enumValues)[number];
export type ChatMode = (typeof chatModeEnum.enumValues)[number];
export type HighlightColor = (typeof highlightColorEnum.enumValues)[number];
