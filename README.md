# 24x7 Lumenous

A Bible **reading app first** and a study chatbot second. Readers can open any chapter without an account, tap a verse,
and choose **Explain** or **Help me understand**. A floating widget then streams an explanation grounded only in verses
loaded from the database. Accounts add progress, streaks, notes, highlights, bookmarks, reading plans, and saved
conversations. An admin panel manages users, translations, plans, the bot, moderation, and the audit log.

**Scripture on screen always comes from Postgres.** The model never supplies the verse text the reader sees, and a
citation renders only if that verse was retrieved or pinned for that turn.

## 🖼️ User interface
<img src="/images/home-page.png" width="50%"><img src="/images/lumen-page1.png" width="50%">
<img src="/images/lumen-page2.png" width="50%"><img src="/images/lumen-page3.png" width="50%">

## Stack

Next.js 16 (App Router, Server Components) · React 19 · TypeScript strict · Tailwind CSS v4 · shadcn-style components on
Radix · PostgreSQL 16 + pgvector · Drizzle ORM · Better Auth (email/password, optional Google) · Zod · TanStack Query
(widget only) · any OpenAI-compatible chat + embeddings endpoint (server-only). Node.js 22+.

## Quick start

```bash
cp .env.example .env            # fill in BETTER_AUTH_SECRET, DATABASE_URL, optionally AI_* and GOOGLE_*
npm install

# Database: PostgreSQL 16 with the pgvector extension available.
npm run db:migrate              # creates the vector extension + all tables

# Corpus (seed time only; the running app never needs the JSON files).
npm run bible:download          # optional: data/bible is already vendored; re-checks every license
npm run bible:import            # idempotent upsert of kjv, web, asv, dra  (--batch=1000)
npm run plans:seed              # Cover to Cover, Chronological, Bible in a Year (365 days each)

# Optional, needs AI_API_KEY: semantic search + cross-references
npm run bible:embed -- --translation=kjv      # idempotent, batched, resumable (--batch, --max)

npm run dev                     # http://localhost:3000

# To Run the app
# Open first terminal
cd lumen
npm run db:dev

# Open second Terminal
cd lumen
npm run start

```

**First admin:** put your email in `ADMIN_EMAILS` before you sign up, or run `npm run role:grant -- you@example.com admin`
afterwards. The script writes an audit row.

**No local Postgres?** `npm run db:dev` runs PGlite (Postgres compiled to WASM) with the official pgvector extension on
`127.0.0.1:5432`, persisting to `./.pglite`. Set `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres`
and `DATABASE_POOL_MAX=1`. This is for development only; deploy on PostgreSQL 16.

### Checks

```bash
npm run typecheck
npm test          # reference parser, citation guard + safety checks, authorization policy
npm run build
```

## Legal corpus

Texts are vendored from [midvash/bible-data](https://github.com/midvash/bible-data). `scripts/lib/license.ts` is the
gate. Both the download and the import scripts refuse any version whose `metadata.json` license is not
`public-domain` or `cc0`, any slug on the copyrighted blocklist (NIV, ESV, NLT, CSB, NASB, NABRE, TCB, …), and any
slug without a deliberate canon mapping. License name, note, year, and source URL are stored on each `translation` row
and shown in the reader footer and on `/about`. `data/licenses.json` records what was checked and when.

| Slug | Text | Canon | Notes |
|------|------|-------|-------|
| kjv | King James Version (1769) | Protestant, 66 books | |
| web | World English Bible (2000) | Protestant, 66 books | some verses absent by design (shown as — in parallel view) |
| asv | American Standard Version (1901) | Protestant, 66 books | same |
| dra | Douay-Rheims American (1899) | Catholic | see below |

**About the DRA.** This dataset's DRA has **66 books**: there is no Tobit, Judith, Wisdom, Sirach, Baruch, or
1–2 Maccabees, so none were imported and none are offered. It does include the deuterocanonical **chapters** Esther
11–16 and Daniel 13–14 (Susanna; Bel and the Dragon). These are marked as deuterocanonical in the book drawer and on the
chapter page. The DRA uses Vulgate Psalm numbering, and the parallel view says so instead of re-aligning.
The schema, canon map, parser, and drawer all support separate deuterocanonical books (`testament = 'DC'`): if a
licensed dataset with them is imported later, the Deuterocanon group appears automatically for that translation only.

**Filipino/Tagalog.** The dataset carries no Tagalog text, so none is imported. Add Ang Biblia (1905) only after its
metadata proves public domain.

## Architecture

```
src/app/                 routes (Server Components by default)
  read/[translation]/[book]/[chapter]   chapter page: verses in the first HTML, generateMetadata "John 3 · KJV · Lumen"
  api/chat/route.ts                     streaming Explain / Help me understand / freeform (NDJSON)
  api/auth/[...all]/route.ts            Better Auth (database-backed rate limits)
  admin/layout.tsx                      requirePagePermission → 403 for readers; every page re-checks too
src/components/          presentational; "use client" only on interactive leaves
  reader/  ChapterView, VerseRow (server) · ChapterSelection, VerseToolbar, BookDrawer, ReaderChrome, … (client)
  widget/  ScriptureWidget, Thread, Composer, CitationChip, use-chat (client; never server-rendered)
src/server/              all DB and AI access, each file starts with import "server-only"
  ai/        retrieve.ts · prompt.ts · guardrails.ts · stream.ts · cache.ts · limits.ts · client.ts
  bible/     queries.ts (chapters, FTS, pgvector) · canon.ts (navigation, drawer groups)
  progress/  actions.ts ("use server") · queries.ts (dashboard, plans)
  admin/     actions.ts ("use server", permission-checked) · queries.ts
  auth.ts    Better Auth + requireUser / requireRole / requirePermission
  policy.ts  pure role policy (unit-tested)
src/lib/                 pure: reference-parser, verse-id, canon, dates, plan-text
scripts/                 download-bible, import-bible, embed-verses, seed-plans, grant-role, dev-db
```

### How an explanation is produced (`src/server/ai`)

1. **Safety first** (`guardrails.ts`). Crisis or self-harm language (English and Tagalog) stops the request with a
   crisis notice: Philippines 911 and the NCMH Crisis Hotline (1553, 0917 899 8727, 0966 351 4518). The model is not
   called, the request is never rate-limited, and the thread is flagged for moderation. Requests to rewrite Scripture
   or to reproduce a copyrighted translation get a refusal.
2. **Rate limit** (`limits.ts`). Burst, per-user, and per-IP limits read from the `ai_usage` ledger. Signed-out readers
   get a small daily allowance. Admins change the numbers in `/admin/bot`. Only usage is logged (counts, tokens,
   latency), never prompt text. IPs are stored salted and hashed.
3. **Cache** (`cache.ts`). Keyed by translation, start ref, end ref, mode, tradition, UI language, and prompt version,
   and served only when every part matches. Editors and admins can purge it.
4. **Retrieve** (`retrieve.ts`). Pinned verses and three verses either side (from the DB), references named in the
   question (via the parser), full-text hits, and pgvector neighbours restricted to the active translation. "Help me
   understand" adds cross-reference candidates from the pinned verses' stored embeddings, with no API call (full-text
   fallback when there are no embeddings). Context is capped, and every chunk carries its translation id.
5. **Prompt** (`prompt.ts`). The latest `prompt_version` row (admin-editable; each save is a new version), or the code
   fallback as version 0. Mode and tradition rules are added, plus a structured JSON payload: translation id, OSIS refs,
   DB verse texts, context, mode, tradition, UI language, prompt version.
6. **Stream through the citation guard.** The model cites as `[[John 3:16]]`. `CitationStreamFilter` holds back each
   citation until it closes, then validates it against the chapter map and the turn's allowed set. Valid citations
   become canonical `[[cite:kjv:John:3:16]]` tokens; invalid ones (`Genesis 99:1`, real but un-retrieved verses,
   forged tokens) are dropped before they reach the browser. If every citation was dropped, the answer is replaced with
   "I could not ground that in the text I retrieved." The browser re-checks each token against the allowed list before
   drawing a chip.
7. **Persist** the user and assistant messages, retrieval ids, citations, prompt version, model, and token usage for
   signed-in readers. Signed-out threads live in `sessionStorage` and are labelled as such.

Failures stream an `error` event and the widget offers **Retry**, which sends a real new request. There is never a
canned fallback answer. Without `AI_API_KEY`, Explain and Help me understand are visible but disabled, with a note
saying the study aid comes next.

### Reading, progress, and plans

- Selecting a verse never calls the model. Shift+click (or the toolbar's **Extend** toggle on touch) selects a
  contiguous range. Deep links: `/read/kjv/John/3#v16-18`.
- **Mark chapter read** is always explicit. `chapter_progress` is an append-only log (at most one row per chapter per
  local day), so re-reading never rewrites history. Progress counts distinct chapters; the streak counts consecutive
  local dates in the reader's timezone (default Asia/Manila).
- Dwell time counts only while the page is visible, and the server credits no more than wall-clock time since the last
  heartbeat, capped at 2 hours per session.
- Plans follow the calendar: day N is N days after enrolling. Missed days stay missed; tomorrow brings the next day. A
  day is done when each of its chapters has been marked read since the plan started.

### Security and privacy

Every Server Action goes through `runAction` (Zod parse, then the handler) and starts with `requireUser`,
`requireRole`, or `requirePermission`. User rows are always scoped by the session user id, never a client-sent id.
Admin protection is enforced server-side: the admin layout returns 403, each admin page re-checks, and each admin
action refuses readers. Role changes lock the admin rows, so the last admin can never be demoted. Notes render through
`marked` and a strict `sanitize-html` allowlist; verse text and model output render as React text, never as HTML.
Deleting an account cascades through every user-owned table. `/api/export` returns everything as JSON.

### Offline (PWA)

`public/sw.js` keeps **only the last chapter opened**, plus the hashed assets it needs, and serves `/offline` for
anything else. It does not claim the whole Bible works offline. The cached chapter is cleared on sign-out.

## Environment

See `.env.example`. Secrets stay in the environment. `AI_EMBED_DIMENSIONS` must match `EMBEDDING_DIMENSIONS` in
`src/db/schema.ts` (1536). Changing it requires a migration and re-embedding.

## Using Google Gemini

Gemini works through its OpenAI-compatible endpoint. This configuration is tested:

```bash
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
AI_CHAT_MODEL=gemini-3.5-flash
AI_EMBED_MODEL=gemini-embedding-001      # returns 1536 dims when asked — matches the schema
AI_EMBED_DIMENSIONS=1536
AI_REASONING_EFFORT=minimal              # ~2–9 s answers; higher effort spends max_tokens on hidden thinking
```

The prompt is sent as a single system message, with the mode's instructions repeated just before the structured
payload. With multiple system messages and a bare JSON turn, Gemini ignored length and citation rules.

**Free-tier limits are too low for a public site.** Chat allows 20 requests per model per day. Embeddings allow 100
texts per minute, so the full corpus takes about 21 hours: run `npm run bible:embed -- --batch=50 --rpm=90` overnight
(it resumes where it stops), or enable billing. When the provider returns 429, readers see "The study aid has reached
its AI provider's usage limit" with a Retry button, never a made-up answer.

## Known limitations

- Semantic search and embedding cross-references need `npm run bible:embed` (about 124k verses across four
  translations). Until then, search shows full-text results and says semantic results are pending.
- The crisis hotline numbers should be re-verified periodically.
- UI language is English only; the `ui_language` field and cache key are ready for Filipino.
