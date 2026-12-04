# @pintell/worker

The background worker: a NestJS 12 application context (no HTTP framework) running BullMQ 6
processors. It owns every upstream request and every paid model call except the interactive
chat stream (docs/ARCHITECTURE.md, "Queues").

```bash
bun run dev        # nest start --watch, loads the repository-root .env
bun run build      # tsc -p tsconfig.build.json into dist/
bun run start      # node dist/main.js with source maps, loads the repository-root .env
bun run typecheck && bun run lint && bun run test
```

`build` calls `tsc` directly: the Nest CLI's own module graph fails to load on Node older than
22.23 (`ERR_REQUIRE_CYCLE_MODULE` in `ora`), and the output is the same. `dev` still uses the
CLI, so run it on the pinned Node (`.node-version`).

## What runs where

| Queue         | Jobs                                                                                                                                    | Module                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `ingest`      | `sync-worldbank`, `sync-adb`, `sync-ebrd`, `sync-aiib`, `backfill-slice`, `sync-project`, `refresh-fx`                                  | `src/processors/ingest`      |
| `harvest`     | `discover-links`, `fetch-document`, `process-upload`                                                                                    | `src/processors/harvest`     |
| `enrich`      | `classify`, `parse-awards`, `sync-projects`, `enrich-websites`, `enrich-team-leads`                                                     | `src/processors/enrich`      |
| `notify`      | `operator-new-organization`, `contact-request`, `saved-search-digest`, `deadline-reminder`                                              | `src/processors/notify`      |
| `maintenance` | `prune-out-of-scope`, `expire-answer-cache`, `recompute-scores`                                                                         | `src/processors/maintenance` |
| `extract`     | `extract-notice`, `extract-upload`, `transcribe-document`, `summarise-notice`, `extract-pending`                                        | `src/processors/extract`     |
| `index`       | `index-notice`, `index-document`, `compute-neighbours`, `index-pending`, `warm-vector-indexes`, `reindex-scope`, `recompute-neighbours` | `src/processors/index`       |
| `mirror`      | `mirror-pull`, `mirror-document-bytes` (the IFI Aggregator change feed, docs/MIRROR.md)                                                 | `src/processors/mirror`      |

A process consumes exactly the queues in `WORKER_QUEUES` (one BullMQ `Worker` per queue, with
the queue's concurrency from `workerOptions`). Every handler parses its payload with
`parseJobPayload` (a bad payload fails without retries), logs through a child logger carrying
`queue`, `job`, `jobId`, `requestId` and `attempt`, reports failures to Sentry with that context,
and returns a small JSON summary. An unknown job name fails at once (`UnknownJobError`).

## Environment

Shared fragments come from `@pintell/server-kit` (root `.env.example`). Required: `DATABASE_URL`,
`REDIS_URL`, `PERMIFY_ENDPOINT`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
`S3_SECRET_ACCESS_KEY`, `WORKER_QUEUES`. Optional integrations degrade explicitly:
`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `SENTRY_*`, `POSTHOG_*`, `TELEGRAM_*` (both token and
channel, or neither), `CONSOLE_URL`, `PERMIFY_*`, `DATABASE_POOL_MAX`, `LOG_LEVEL`, `RELEASE`,
`APP_ENV`, `SERVICE_NAME` (default `worker`).

| Variable                     | Default             | Meaning                                                                                                              |
| ---------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `WORKER_QUEUES`              | required            | Comma list of queues this process consumes; unknown or repeated names fail the boot.                                 |
| `WORKER_HEALTH_PORT`         | `9464`              | Port of `GET /health/live`.                                                                                          |
| `WORKER_SHUTDOWN_TIMEOUT_MS` | `45000`             | How long active jobs may finish after SIGTERM (below the stop grace: worker-core 60 s, worker-ai 120 s → 110000).    |
| `UPSTREAM_USER_AGENT`        | `Pintell/1.0 (…)`   | User agent for every upstream and document host; put a contact URL in it.                                            |
| `SCHEDULES_ENABLED`          | `true`              | Register recurring job schedulers at boot (off: none touched at all).                                                |
| `INITIAL_SYNC_ENABLED`       | `true`              | On an empty `notices` table, an `ingest` worker queues one `startup` sync per source.                                |
| `INGEST_FOCUS_ONLY`          | `true`              | Store only notices of the focus group (World Bank ingest gate).                                                      |
| `FOCUS_COUNTRY_GROUP`        | `cis_plus`          | The focus group; unknown ⇒ ingest widens (logged), prune refuses.                                                    |
| `ADB_SYNC_ENABLED`           | `true`              | Schedule the ADB listing sync.                                                                                       |
| `ADB_BROWSER_ENABLED`        | `true`              | Read ADB project pages in Chromium when IATI lacks a project or its file fails.                                      |
| `ADB_CMS_BROWSER_ENABLED`    | `true`              | Pass Imperva's check on the ADB CMS in Chromium (Imperva cookies only) when it answers instead of the CMS.           |
| `ADB_BROWSER_PYTHON`         | `python`            | Python with `nodriver` installed; the worker image sets its own virtualenv path.                                     |
| `EBRD_SYNC_ENABLED`          | `true`              | Schedule the EBRD listing sync.                                                                                      |
| `AIIB_SYNC_ENABLED`          | `true`              | Schedule the AIIB static-register sync.                                                                              |
| `BACKFILL_ENABLED`           | `true`              | Schedule and run archive backfill slices.                                                                            |
| `HARVEST_ENABLED`            | `true`              | Schedule discovery and fetch linked documents.                                                                       |
| `INGEST_ENABLED`             | `true`              | Pintell's own aggregation (`AGGREGATE_JOBS`); must be `false` with `MIRROR_MODE=write`.                              |
| `MIRROR_MODE`                | `off`               | IFI Aggregator mirror: `off`, `shadow` (compare), `write` (apply); `IFI_*` required unless off (docs/MIRROR.md).     |
| `AI_CLASSIFY_ENABLED`        | `false`             | Paid: escalate unsure rule classifications to Claude.                                                                |
| `ENRICHMENT_AI_ENABLED`      | `false`             | Paid: winner websites and team-lead profiles via web search.                                                         |
| `EXTRACTION_ENABLED`         | `false`             | Paid: model layers for every focus notice and the `extract-pending` schedule. Off: L1 only, model layers on request. |
| `INDEXING_ENABLED`           | `false`             | Paid: `index-pending` schedule and `index-*` follow-ups.                                                             |
| `RFP_IN_TOR_COMPLIANCE`      | `true`              | Read RFP sections as part of the ToR for compliance (the API shows them the same way).                               |
| `AI_SEARCH_PROVIDER`         | `auto`              | `auto` = Gemini or nothing; `gemini`; `anthropic` (billed search).                                                   |
| `EXTRACTION_MODEL`           | `claude-sonnet-5-5` | Claude model for L2/L3 and summaries; must be priced in `MODEL_PRICES` or the boot fails (`extract-config.ts`).      |
| `EMBEDDING_TEXTS_PER_MINUTE` | `0`                 | Texts per minute this process embeds (shared by its jobs); `0` = unpaced.                                            |

Tunables (`src/config/tunables.ts`, listed in the root `.env.example`) are all optional and
default to the shipped values: `*_INTERVAL_MINUTES` retime a schedule on its own minute offset
(an interval must divide an hour, or be whole hours dividing a day); `*_BATCH_SIZE`,
`HARVEST_DISCOVER_LIMIT` set sweep sizes (validated against the job's own maximum); `SYNC_*`,
`BACKFILL_*`, `ADB_*`, `EBRD_*`, `AIIB_*`, `PROJECT_*` set upstream page caps, delays and refresh
periods; `HARVEST_MAX_BYTES`, `HARVEST_PER_HOST_DELAY_MS`, `HARVEST_HTTP_TIMEOUT_MS`,
`HARVEST_RETRY_*` set the document fetcher's limits and retry ladder.

The ADB browser helper is confined to `www.adb.org/projects/<id>/main`. It runs Chromium
without a visible window, using the installed browser's user agent for its headless session.
The worker image installs Chromium and `nodriver`; locally, install `nodriver==0.48.1` for the
Python named by `ADB_BROWSER_PYTHON`. ADB pages that
return “Page not Found” are reported as source errors and retried by the existing project
retry schedule. The CMS tender walk and IATI XML reads continue to use HTTP.

A paid schedule is registered only when its own flag is on; a flag present for one feature is
never consent to spend on another. Uploads (`process-upload` → `extract-upload`,
`index-document`, with `transcribe-document` in between for a scan) are user-initiated and
quota-governed, so they are not gated by these flags.

## Runtime contracts

- **Health**: `GET :WORKER_HEALTH_PORT/health/live` → `{ status, release, queues }`, 200 only
  while every worker runs with Redis connected; `starting`, `degraded` and `shutting_down`
  answer 503. Anything else is 404. `cache-control: no-store`.
- **Heartbeat**: `pintell:worker:heartbeat:<hostname>:<pid>` = `{ release, queues, at }`
  (`heartbeatSchema` in `src/runtime/heartbeat.ts`), 30 s TTL, rewritten every 10 s, deleted on
  shutdown.
- **Shutdown** (SIGTERM/SIGINT): liveness 503 → heartbeat removed → workers stop taking jobs and
  drain up to `WORKER_SHUTDOWN_TIMEOUT_MS` (then the job signal aborts; anything still running is
  left to BullMQ's stalled-job recovery) → health server, queues, Redis, pool, PostHog closed →
  Sentry flushed → exit 0 (1 if a step failed). Fatal boot errors exit 1.
- **Cache tag**: after writes to notices the worker increments `pintell:cache:tag:tenders`; the
  API folds the counter into the keys it caches tender lists, facets and stats under.
- **Notifications**: `notifications.type` is the contract's `kind` (`saved_search_match`,
  `deadline_reminder`, `document_failed`) and `payload` is exactly its `data`, validated with
  `notificationSchema` before insert.
- **Scores**: `match_scores.breakdown` is `matchScoreSchema.shape.breakdown`,
  `explanation` is the JSON text of the reasons array (`matchReasonSchema[]`),
  `scorer_version` = `MATCH_SCORER_VERSION` (1). Coverage has no column and is not stored.
- **Sync runs**: `sync_runs.trigger` is the payload trigger (`schedule`, `operator`, `startup`)
  or `backfill`; counters without a column are in `details`.
- **Backfill lease**: Redis `pintell:lease:ingest:worldbank:backfill-slice` (120 s, renewed per page).
- **Operator link**: `${CONSOLE_URL}/organizations/<id>`.

## Tender filters (shared with the API)

The saved-search digest builds its SQL with `tenderFilterConditions` from `@pintell/db` after
resolving geography with `resolveTenderFilters` from `@pintell/domain/tenders` — the same two
calls the API's tender list and saved-search preview make, so an alert matches exactly what the
list shows. Semantics are documented on the builder in `packages/db/src/queries/tender-filters.ts`.

## Injection tokens (`src/infra/tokens.ts`, provided globally by `InfraModule`)

| Inject                                                                     | Value                                                         |
| -------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `WORKER_SETTINGS`                                                          | `WorkerSettings` (release, queues, feature flags, user agent) |
| `LOGGER`                                                                   | root pino `Logger` (handlers log through `context.log`)       |
| `DATABASE` / `DATABASE_HANDLE`                                             | Drizzle `Database` / pool handle (shutdown only)              |
| `REDIS_QUEUE` / `REDIS_CACHE`                                              | ioredis `queue-worker` / fail-fast `cache` connections        |
| `AUTHZ`                                                                    | `Authz` (Permify) client                                      |
| `ANALYTICS`                                                                | `Analytics` (PostHog, no-op without key)                      |
| `CLAUDE_CLIENT`                                                            | `ClaudeClient \| null`                                        |
| `SEARCH_PROVIDER`                                                          | `SearchProvider \| null` per `AI_SEARCH_PROVIDER`             |
| `LIVENESS_FETCHER`                                                         | `DocumentFetcher` with a 256 kB cap for liveness probes       |
| class `ObjectStore`, `DocumentFetcher`, `HostThrottle`, `TelegramNotifier` | shared clients                                                |
| class `JobProducer`                                                        | typed `enqueue` / `enqueueMany` across queues (`JobsService`) |
| class `Clock`, `ErrorReporter`, `LeaseStore`, `CacheTags`                  | time, Sentry, Redis leases, cache tags                        |

## AI pipeline (`extract`, `index`)

Parity L-21, L-24..L-26, L-30, L-31, L-34, L-39, L-67. Both modules are registered in
`src/processors/registry.ts`; their own variables are parsed when the module is built.

**A source is read by three requests on Anthropic's API.** The API compiles the output schema
into a grammar and refuses the one that holds the whole Module 1 answer ("The compiled grammar
is too large"; measured in `@pintell/ai` `grammarWeight`: the API accepts a weight of 72, the
whole answer weighs twice that). So a notice body, a document read whole and every chunk of a
long one are each read by the answer's three parts, sent together over the same text
(`RequirementExtractor.requests`): `requirements`, `positions` and `selection` (evaluation
criteria, required documents, the selection's rules, the scope summary). Their answers are
merged into one; a part that fails leaves the others' rows in place and its error on the layer.
Spend holds and quota reservations count every request (`sourceCalls`, `planCalls`): a full
reading holds three prompts and three output budgets where it held one, and bills the text
three times (each schema has its own prompt cache). An expert search asks `positions` alone,
`summarise-notice` asks `selection` alone: one request each. An expert search of a file its
organization already searched (the same `documents.sha256`, a reading that found positions) is
not read again: `read-expert-search` takes over that reading's positions with no request and no
charge (`ExpertSearchStore.earlierReading`; never another organization's). A test in `@pintell/ai` (`answer-schemas.test.ts`) holds each part's
schema under the measured limit, so a field added to one fails there and not in production.

- **`extract-notice`** `{ noticeId, layers, force, reason }`: a `new_document` job (a public
  document fetched, captured, mirrored or transcribed) is queued five minutes late
  (`NEW_DOCUMENT_SETTLE_MS`) and deduplicated only with other `new_document` jobs of the notice, so
  the documents that arrive together are read in one pass and a requested read never waits behind
  them. The model layers (L2, L3) run
  when `EXTRACTION_ENABLED` is on, `reason` is `operator` or `requested`, or an organization has
  asked for the tender's analysis (`analysis_requests`); otherwise only L1 runs. `pendingDecision` (unless `force`) over the public
  runs and the fetch time of the newest usable mirrored document; then L1 → L2
  (`prepareNoticeBody` + `RequirementExtractor`) → L3 (`selectNoticeDocuments`, `planDocument`,
  `readDocument`, ≤ 3 documents) over canonical text. A `running` run row is written first (a
  crash still counts as an attempt); every model call returns before one transaction writes the
  run (layers, model, prompt version, tokens incl. cache, cost, duration, error, stats), the
  `other:` keys, requirements (`review_status` `pending` below `REVIEW_CONFIDENCE_THRESHOLD`),
  expert positions (role slug kept only if in `expert_types`), evaluation criteria, required
  documents and `notice_summaries`. Public rows of the layers the run **completed without an
  error** are replaced; a failed layer keeps its earlier rows. Keys of layers not re-run seed the
  pass. When a document the shown rows quote is a transcribed public scan, the pages of those
  quotes are read a second time before the run is written (`checkPublicScans`, the same
  `ScanQuoteCheck` as an upload's), held on the pass's own spend hold and logged as
  `public_transcription`; each row stores the verdict in `scan_check` and the run's
  `stats.scanCheck` counts them (its cost is there too, and in `ai_calls`, not in the run's
  `cost_usd`). A pass that may run the paid layers with L3 asked for has its notice's public
  scans queued for transcription first (`PublicScanSweep.queueFor`), whatever it then decides:
  the way a tender someone asked about gets its scans read while the sweep is off. While any scan
  of the notice is being transcribed, the pass leaves L3 out (`awaitsScans`; `awaiting_scans`
  when L3 was all it had to read): the last scan to finish hands the notice on and L3 reads every
  document once. Follow-ups (never fail the job): `recompute-scores` per organization holding a
  compliance/match score for the notice, `index-notice` if the body has no index entry
  (`INDEXING_ENABLED`), `summarise-notice` when verified rows exist but no summary.
- **`extract-upload`**: L3 on the private document only, seeded with the public established keys;
  rows carry `owner_organization_id`; members of the organization get `document_ready`
  (`requirementsFound` = verified rows) or `document_failed` (`unsupported_document` when nothing
  is readable — no run then; `service_unavailable` when the run failed). A retry after a
  successful run is a no-op. Not gated by `EXTRACTION_ENABLED` (user-initiated). When the upload
  is a transcribed scan, the pages its shown quotes come from are read a second time and every
  row (requirement, position, criterion, required document) is stored with what that reading
  says in `scan_check`; the run's `stats.scanCheck` counts them.
- **`transcribe-document`**: gives an organization's scanned upload (a PDF without a text layer,
  at most 150 pages) a text. The file is cut into batches of ten pages, the model transcribes
  each through its PDF input, and the pages become `document_texts.text` with
  `source = 'transcribed'` and the record of what made them (`transcription`: model, pages,
  missing pages, tokens, cost); the document turns `fetched` and `has_text_layer` stays false.
  Printed page numbers and running headers or footers are left out of the pages (the prompt asks
  for it, and a line at a page's edge that holds nothing but that page's own number is taken out
  besides), so a sentence that runs on to the next page reads on in the text and in its quotes.
  Charged to the organization's monthly tokens: the worst case is reserved before the first
  request, the real usage settled after the last; the calls are logged as `transcription`. A scan
  the same organization uploaded before (the same `documents.sha256`), transcribed whole with the
  current prompt version, is not transcribed again: its text and record are copied over with no
  request and no charge (`ScanStore.earlierTranscription`; the copy's record shows 0 tokens). A page
  no answer gave is marked in the text, listed in the record and named in `last_error`
  (`transcription_gaps: …`), never filled in. Then it queues what `process-upload` queues for a
  readable file. Needs Anthropic's own API (a gateway carries text only). The record also keeps where each page stands in the text (`pageSpans`): when
  `read-expert-search` has read a transcribed scan, the pages its quotes come from are read a
  second time, each alone (`ScanQuoteCheck`, charged the same way), and every position stores
  whether that reading holds its quote too (`scanCheck`: `confirmed`, `differs` or `unchecked`).
  A quote that runs over a page break is held against the second readings of both its pages,
  laid end to end as the text lays out the first.
  A transcription can put a plausible word where the page prints another; two readings made
  apart rarely do it alike.
  A **public scan** (payload `{ documentId }`, no organization) is queued by `extract-pending`
  or by a paid notice pass and transcribed by `PublicScanTranscription`: the document must
  still be linked by an open notice of the reading scope (`documentReadScope`: a tender an
  organization asked about, in any country, or under `EXTRACTION_ENABLED` a focus notice; the
  scope a fetched public document is read again for, too), the whole worst case is held against the
  public spend ceilings before the first request (`SpendGuard`, feature
  `public_transcription`), and the calls are logged as `public_transcription`, which the
  ceilings read from `ai_calls` (`PUBLIC_CALL_FEATURES` in `@pintell/db`). The text is handed on
  as a fetched public document is (`PublicDocumentFollowUps`: `index-document`, `extract-notice`
  with `new_document`, delayed `NEW_DOCUMENT_SETTLE_MS` = 5 minutes so documents that arrive together
  are read together), except to a notice another of whose scans is still queued
  (`noticesAwaitingScans`): the last of them to finish, transcribed or failed, hands that notice
  on, so a tender with three scans is read again once. Nobody waits on it, so a failure stays on the row for the operator:
  `no_text` with `last_error` `<reason>: transcription: <detail>`. A failure that cost nothing
  (`out_of_scope`, `spend_cap`, an unanswered request after the queue's two attempts, no model)
  sets `next_attempt_at` six hours on, when the sweep may queue it again; a billed one, or a file
  that cannot be read, is not retried on its own.
- **`summarise-notice`**: only for a notice with requirements and no summary, with
  `EXTRACTION_ENABLED` and a key. The extractor has no summary-only mode: the one Module 1
  request that carries the summary is made (the `selection` answer) and only the summary and
  confidence are kept; the drafts beside it are counted in `stats.draftsDiscarded` and discarded
  (they would bypass the pass's ledger).
- **`extract-pending`**: open focus opportunities (known focus group only), `pendingDecision`
  per notice (a document newer than the last successful run makes it due when L3 is asked for),
  at most `limit` `extract-notice` jobs at the deepest layer set the deployment can pay for.
  While L3 is affordable and a model is configured it also queues public scans for
  transcription (`PublicScanSweep`): public PDFs without a text layer (any length; a scan longer than
  150 pages is read as far as its first 150, which fill the text cap) linked by an
  open notice of the reading scope (a focus notice, or a tender an organization asked about in
  any country), never tried, due for a retry or whose queued mark is six
  hours old (a lost job), and only those the notice's reading would take (`scansWorthReading`:
  ranked as `selectNoticeDocuments` ranks documents, a page counted as 2,000 characters (measured
  on the first public scans: 1,834 a page in all, 2,516 a document's median), at
  most three documents a notice). At most ten a sweep, soonest deadline first; each is marked
  `transcription_queued: …` (the API shows it as queued) and queued as `transcribe-document`
  `{ documentId }`. A mirrored scan whose bytes are still at the aggregator gets
  `mirror-document-bytes` (`read`) instead, at most five a sweep, and a later sweep queues it.
- **`index-notice`**: canonical body → `decide()` → `chunkSentences` → `indexSource` (`award`
  for Contract Award notices) → `stampClassification`; an open opportunity then gets
  `compute-neighbours`. A current source is passed without chunks (re-stamped, marked checked).
- **`index-document`**: PDF → `chunkPdfSpans` over `document_spans`; an upload →
  `chunkStructured` (DOCX/HTML from the stored bytes, text as Markdown; `canonical` as
  `normalise`) with its owner; anything else, or a structure that cannot be read → sentences
  (the reason is logged and returned). Filed under the first notice that linked it. Mirrored
  documents wait for `INDEXING_ENABLED`; uploads do not.
- **`index-pending`**: `pendingSources` → `index-notice`/`index-document`; without
  `GEMINI_API_KEY` they are indexed for keyword search only (no vectors, recorded as
  `keyword-only`, so a key added later re-embeds them); then up to 40 `compute-neighbours`:
  `SimilarAwards.pendingNotices`, then open focus tenders whose list is older than 24 h.
- **`compute-neighbours`**: `SimilarAwards.compute`. **`warm-vector-indexes`** (every 5 min,
  `indexing` feature, not paid): `warmVectorIndexes` (legacy: 2.1 s cold vs 32 ms warm).
- `enrich/parse-awards` stamps `is_award` onto indexed chunks, `enrich/classify` stamps the
  direction, `maintenance/expire-answer-cache` runs `AnswerCache.sweep()` (expiry + size cap).

**Grounding report (L-67)**: `bun run eval:grounding [min-rate]` reads
`evaluation/goldset/*.txt` (`GOLDSET_DIR` overrides), runs L1 — plus L2/L3 only when
`ANTHROPIC_API_KEY` is set (paid; use a spend-limited key) — and prints JSON
`{ measured, note, promptVersion, model, layers, notices: [{ id, requirements, quotes,
grounded, rate, error }], total: { quotes, grounded, rate, emptyNotices } }`. The gold set has
no annotations, so only grounding is measured; exit code 1 when the overall rate is below
`min-rate`.

## Adding a queue (the `extract` / `index` extension point)

1. Write handlers `(payload: JobPayload<'extract-notice'>, context: JobContext) => Promise<JobResult>`.
2. Build the processor with `queueProcessor('extract', { 'extract-notice': …, 'extract-pending': …,
'extract-upload': …, 'summarise-notice': … })` — the `QueueHandlers<'extract'>` type makes a
   missing job a compile error — and provide it:

   ```ts
   @Module({
     providers: [
       ExtractProcessor,
       { provide: queueProcessorToken('extract'), useExisting: ExtractProcessor },
     ],
   })
   export class ExtractModule {}
   ```

3. Register it: one import and one entry in `PROCESSOR_MODULES` (`src/processors/registry.ts`).

Boot verifies that every consumed queue has a module and that its processor handles every job
name of the queue; `extract`/`index` without the module fail with a message naming the AI pipeline.
Schedules for the queue (`extract-pending`, `index-pending`, `warm-vector-indexes`) are then
registered automatically by the process consuming it, behind `EXTRACTION_ENABLED` /
`INDEXING_ENABLED`.

## Notes

- Gemini web search is called over its REST endpoint (`src/infra/gemini-search.ts`) because the
  `@google/genai` SDK behind `GeminiSearchProvider` is not a dependency of this app.
- ADB and EBRD rows are stored without the ingest gate (their listings hold open notices only;
  a declined row would be re-read every tick) and are never pruned.
- Parity: L-01..L-09, L-10..L-17 and L-18..L-21 orchestration, L-42, L-45 (job side), L-63;
  AI pipeline: L-21, L-24..L-26, L-30, L-31, L-34, L-39, L-67.
