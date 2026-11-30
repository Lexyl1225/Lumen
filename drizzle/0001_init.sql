CREATE TYPE "public"."ai_usage_status" AS ENUM('ok', 'cached', 'error', 'refused', 'crisis', 'rate_limited');--> statement-breakpoint
CREATE TYPE "public"."canon" AS ENUM('protestant', 'catholic');--> statement-breakpoint
CREATE TYPE "public"."chat_mode" AS ENUM('explain', 'understand', 'ask');--> statement-breakpoint
CREATE TYPE "public"."chat_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."highlight_color" AS ENUM('amber', 'sage', 'sky', 'rose');--> statement-breakpoint
CREATE TYPE "public"."plan_kind" AS ENUM('canonical', 'chronological', 'yearly', 'custom');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('reader', 'editor', 'admin');--> statement-breakpoint
CREATE TYPE "public"."testament" AS ENUM('OT', 'NT', 'DC');--> statement-breakpoint
CREATE TYPE "public"."tradition" AS ENUM('textual', 'protestant', 'catholic');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text,
	"ip_hash" text NOT NULL,
	"kind" text NOT NULL,
	"mode" "chat_mode",
	"status" "ai_usage_status" NOT NULL,
	"model" text,
	"tokens_in" integer DEFAULT 0 NOT NULL,
	"tokens_out" integer DEFAULT 0 NOT NULL,
	"latency_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_id" text,
	"actor_email" text,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "book" (
	"id" serial PRIMARY KEY NOT NULL,
	"translation_id" text NOT NULL,
	"osis" text NOT NULL,
	"name" text NOT NULL,
	"testament" "testament" NOT NULL,
	"position" integer NOT NULL,
	"chapter_count" integer NOT NULL,
	"verse_counts" integer[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookmark" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"verse_id" text NOT NULL,
	"label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chapter_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"translation_id" text NOT NULL,
	"osis" text NOT NULL,
	"chapter" integer NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"role" "chat_role" NOT NULL,
	"content" text NOT NULL,
	"mode" "chat_mode" NOT NULL,
	"pin_ref" text,
	"retrieval" jsonb,
	"citations" jsonb,
	"flagged" boolean DEFAULT false NOT NULL,
	"prompt_version" integer,
	"model" text,
	"tokens_in" integer,
	"tokens_out" integer,
	"cached" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_thread" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"translation_id" text,
	"flagged" boolean DEFAULT false NOT NULL,
	"flag_reason" text,
	"reported_at" timestamp with time zone,
	"hidden_at" timestamp with time zone,
	"hidden_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "explanation_cache" (
	"id" serial PRIMARY KEY NOT NULL,
	"translation_id" text NOT NULL,
	"start_ref" text NOT NULL,
	"end_ref" text NOT NULL,
	"mode" "chat_mode" NOT NULL,
	"tradition" "tradition" NOT NULL,
	"ui_language" text NOT NULL,
	"prompt_version" integer NOT NULL,
	"content" text NOT NULL,
	"citations" jsonb NOT NULL,
	"retrieval" jsonb NOT NULL,
	"model" text NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "highlight" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"verse_id" text NOT NULL,
	"color" "highlight_color" DEFAULT 'amber' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "note" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"translation_id" text NOT NULL,
	"osis" text NOT NULL,
	"chapter" integer NOT NULL,
	"verse_start" integer NOT NULL,
	"verse_end" integer NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"kind" "plan_kind" DEFAULT 'custom' NOT NULL,
	"day_count" integer NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "plan_day" (
	"id" serial PRIMARY KEY NOT NULL,
	"plan_id" integer NOT NULL,
	"day_index" integer NOT NULL,
	"osis" text NOT NULL,
	"chapter_start" integer NOT NULL,
	"chapter_end" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_enrollment" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"plan_id" integer NOT NULL,
	"started_on" date NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prompt_version" (
	"id" serial PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"system_prompt" text NOT NULL,
	"model" text NOT NULL,
	"temperature" real DEFAULT 0.2 NOT NULL,
	"note" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prompt_version_version_unique" UNIQUE("version")
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "reading_position" (
	"user_id" text PRIMARY KEY NOT NULL,
	"translation_id" text NOT NULL,
	"osis" text NOT NULL,
	"chapter" integer NOT NULL,
	"verse" integer DEFAULT 1 NOT NULL,
	"scroll" real DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reading_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_beat_at" timestamp with time zone DEFAULT now() NOT NULL,
	"visible_seconds" integer DEFAULT 0 NOT NULL,
	"translation_id" text NOT NULL,
	"osis" text NOT NULL,
	"chapter" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "translation" (
	"slug" text PRIMARY KEY NOT NULL,
	"short_name" text NOT NULL,
	"name" text NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"license" text NOT NULL,
	"license_note" text,
	"year" integer NOT NULL,
	"source_url" text NOT NULL,
	"canon" "canon" NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"verse_count" integer DEFAULT 0 NOT NULL,
	"imported_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"role" "role" DEFAULT 'reader' NOT NULL,
	"timezone" text DEFAULT 'Asia/Manila' NOT NULL,
	"tradition" "tradition" DEFAULT 'textual' NOT NULL,
	"ui_language" text DEFAULT 'en' NOT NULL,
	"prefs" jsonb,
	"suspended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verse" (
	"id" text PRIMARY KEY NOT NULL,
	"translation_id" text NOT NULL,
	"book_id" integer NOT NULL,
	"osis" text NOT NULL,
	"chapter" integer NOT NULL,
	"number" integer NOT NULL,
	"text" text NOT NULL,
	"tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('english', "text")) STORED,
	"embedding" vector(1536),
	"embedding_model" text
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_setting" ADD CONSTRAINT "app_setting_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book" ADD CONSTRAINT "book_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmark" ADD CONSTRAINT "bookmark_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookmark" ADD CONSTRAINT "bookmark_verse_id_verse_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verse"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_progress" ADD CONSTRAINT "chapter_progress_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_progress" ADD CONSTRAINT "chapter_progress_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_thread_id_chat_thread_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."chat_thread"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_thread" ADD CONSTRAINT "chat_thread_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_thread" ADD CONSTRAINT "chat_thread_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_thread" ADD CONSTRAINT "chat_thread_hidden_by_user_id_fk" FOREIGN KEY ("hidden_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "explanation_cache" ADD CONSTRAINT "explanation_cache_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "highlight" ADD CONSTRAINT "highlight_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "highlight" ADD CONSTRAINT "highlight_verse_id_verse_id_fk" FOREIGN KEY ("verse_id") REFERENCES "public"."verse"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan" ADD CONSTRAINT "plan_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_day" ADD CONSTRAINT "plan_day_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_enrollment" ADD CONSTRAINT "plan_enrollment_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_enrollment" ADD CONSTRAINT "plan_enrollment_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prompt_version" ADD CONSTRAINT "prompt_version_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_position" ADD CONSTRAINT "reading_position_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_position" ADD CONSTRAINT "reading_position_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_session" ADD CONSTRAINT "reading_session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_session" ADD CONSTRAINT "reading_session_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verse" ADD CONSTRAINT "verse_translation_id_translation_slug_fk" FOREIGN KEY ("translation_id") REFERENCES "public"."translation"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verse" ADD CONSTRAINT "verse_book_id_book_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."book"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ai_usage_user_time_idx" ON "ai_usage" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_ip_time_idx" ON "ai_usage" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_time_idx" ON "ai_usage" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_log_time_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "book_translation_osis_uq" ON "book" USING btree ("translation_id","osis");--> statement-breakpoint
CREATE UNIQUE INDEX "bookmark_user_verse_uq" ON "bookmark" USING btree ("user_id","verse_id");--> statement-breakpoint
CREATE INDEX "chapter_progress_user_chapter_idx" ON "chapter_progress" USING btree ("user_id","translation_id","osis","chapter");--> statement-breakpoint
CREATE INDEX "chapter_progress_user_time_idx" ON "chapter_progress" USING btree ("user_id","completed_at");--> statement-breakpoint
CREATE INDEX "chat_message_thread_idx" ON "chat_message" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX "chat_thread_user_idx" ON "chat_thread" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "explanation_cache_key_uq" ON "explanation_cache" USING btree ("translation_id","start_ref","end_ref","mode","tradition","ui_language","prompt_version");--> statement-breakpoint
CREATE UNIQUE INDEX "highlight_user_verse_uq" ON "highlight" USING btree ("user_id","verse_id");--> statement-breakpoint
CREATE INDEX "note_user_chapter_idx" ON "note" USING btree ("user_id","translation_id","osis","chapter");--> statement-breakpoint
CREATE INDEX "plan_day_plan_idx" ON "plan_day" USING btree ("plan_id","day_index");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_enrollment_one_active_uq" ON "plan_enrollment" USING btree ("user_id") WHERE "plan_enrollment"."active";--> statement-breakpoint
CREATE INDEX "reading_session_user_time_idx" ON "reading_session" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "verse_ref_uq" ON "verse" USING btree ("translation_id","osis","chapter","number");--> statement-breakpoint
CREATE INDEX "verse_tsv_idx" ON "verse" USING gin ("tsv");--> statement-breakpoint
CREATE INDEX "verse_embedding_idx" ON "verse" USING hnsw ("embedding" vector_cosine_ops);