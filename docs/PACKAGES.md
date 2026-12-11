# Package guide

How to use each shared package, and the rules its authors want callers to respect.
Read the package's `src/index.ts` for the full surface; this page is the short version.

## @pintell/contracts

- Enums (`src/enums/*`), expression grammar and requirement drafts (`src/compliance/*`),
  money/errors/pagination primitives, and the HTTP contract (`src/api/**`): for each endpoint
  `xxxQuerySchema` / `xxxBodySchema` / params schema + response schema + inferred types.
- `API_ROUTES` builds every path (`API_ROUTES.tenders.detail(id)` → `/v1/tenders/<encoded id>`).
- SSE: `chatStreamEventSchema`, `torLetterStreamEventSchema` (+ known/terminal event names).
- Server obligations: instants are ISO with offset; any scraped URL that is not http/https is
  sent as `null` (`httpUrlSchema` rejects the whole payload otherwise); a vendor only ever sees
  requirement rows with `grounding: 'verified'` that are not review-rejected — the rest are
  counted in `excluded`; `/v1/health/ready` answers 503 with the error envelope.
- Query strings: repeated keys are lists, booleans are exactly `true`/`false`, `page ≤ MAX_PAGE`.
- `ensureError(caught)` is the only place `unknown` appears in the codebase.

## @pintell/db

- `createDatabase({ url, maxConnections, applicationName })` → `{ db, sql, close }`;
  types `Database`, `Transaction`, `Executor` (either).
- Helpers: `pageToOffset`, `estimateRowCount` (null before first ANALYZE), `excluded(column)` for
  upserts, token quota `usagePeriod`, `resolveTokenLimit`, `reserveTokens`, `settleTokens`,
  `releaseTokens` — every granted reservation must end in settle or release. Each hold is a
  `token_reservations` row written with the usage update; `reclaimStaleReservations` (hourly
  worker sweep) frees exactly the holds a crashed process left behind.
- `@pintell/db/schema`: all tables, enums, relations; `isOpportunityNotice()`,
  `isHarvestQueued()`, `noticeListOrder()` — use them (partial indexes match literal predicates
  only; write `where is_award`, never a bound parameter).
- Integrity rules enforced by the database: an `other:` key must exist in `requirement_keys`
  (`is_canonical = false`) before a requirement uses it; `subcategory` / `consulting_audience`
  only when `category = 'consulting'`; an uploaded document has an owner organization, a mirrored
  one has a URL and no owner.
- Prepared statements are on: direct connection, or PgBouncer ≥ 1.21 with prepared statements.
- Scripts: `dist/scripts/migrate.js` (advisory-locked, idempotent, one transaction, 5 s
  `lock_timeout` with bounded retries: docs/DEPLOYMENT.md, "Migrations"), `dist/scripts/seed.js`
  (run on every deploy). Locally: `bun run db:migrate`, `bun run db:seed`.
- `meta/_journal.json` must date each migration after the one before it: drizzle skips an
  entry dated earlier than the newest applied one (`migration-journal.test.ts` enforces it).
- Integration tests (`*.int.test.ts`, `bun run test:int`) run against a throwaway
  `pintell_it_*` database built from the migrations; the regular `bun run test` skips them.

## @pintell/domain

- `/text`: `canonical`, `containsQuote`, `QuoteMatcher`, `splitSentences`, `sentenceRanges`.
- `/compliance`: `evaluateRequirement`, `assess(requirements, bid, { declarations, fx })`,
  `scoreRows`, `describe` (tokens + English fallback), `missingInputs`, `assessmentPayload`,
  `validateExpression` / `validateRequirementDraft`, `verifyQuote`, `extractL1`,
  `runExtraction({ layers, noticeBody, documents, referenceYear, seedKeys, runners, clock })`,
  `pendingDecision` / `establishedKeys`, `selectDisplayRequirements`, viewer
  `chooseSource` / `sourcePayload` / `Locator`. `FxRates.getRate(from, to)` returns units of
  `to` for one `from`. Profile money is `{ amount, currency }`; a bare number against a money
  threshold is `unknown` (`currency_mismatch`) by design.
- `/tenders`: `resolveDeadline`, classification (+ `shouldApplyRulesGuess` so `manual`/`ai`/`agent`
  labels are never overwritten), `ingestScope` (prune must refuse when `restricted` is false),
  sanitiser + `htmlToText(html, { keepLinkTargets: true })` (run before link/contact extraction),
  notice links, three-tier contacts (shape = `contactSchema`), ESRS contacts, award parser
  (`AWARD_PARSER_VERSION = 4`; re-parse older rows; a bid maps to `awardBidderSchema` with
  `name` = lead member and `jvMembers` when more than one), `companyNameKey` / `companySlug`,
  `mergeFirms` (which name keys are one firm; ARCHITECTURE.md, "One firm, many spellings"),
  `tenderSlug`, CSV review round-trip, `isOpen` / `isOpportunity` / `tenderStage`.
- `/matching`: `scoreMatch(...)` → `{ score, hardEligibilityPass, breakdown, reasons, coverage }`;
  the contract's `explanation` is `reasons`; `fxFromQuotes` builds `FxRates` from the EUR table.

## @pintell/sources

- World Bank: `planWorldBankSyncRequests` → `walkWorldBankSync` (batches per page) →
  `planUpserts(batch.notices, storedHashes)` → write → `recordUpsertPlan`; scope gate
  `createScopeFilter` + `splitByScope`.
- Backfill: `planMissingPartitions`, `choosePartition`, `runBackfillSlice({ onPage, renewLease })`,
  `summariseBackfill`, `BACKFILL_LEASE` (`{ key, ttlMs: 120000 }` — the worker holds the lease).
- ADB / EBRD: `walkAdbNotices`, `walkEbrdNotices` take a `lookup` of stored listing state; store
  both `listingHash` and `contentHash`, and record the read time on every notice of a batch.
  A batch also carries `countryCorrections`, `sectorCorrections` and the `projects` its notices
  state. `walkAdbNotices({ files })` hands every file a CSRN lists to the host's
  `CapturedFileStore` (`save`, `versions`) as it is downloaded; `AdbProjectsClient` is ADB's
  `ProjectRegistry` (`mirror(due)` → `ProjectMirrorResult`, `project: null` = not in IATI).
- Every notice carries `opportunity: SourceOpportunity` (kind, sector labels and keys, budget
  type, `OpportunityDetails` or null) and `attachments` with a `DocumentKind`; a source
  that states none of it uses `PLAIN_OPPORTUNITY`. Sector labels map with `mapSectors`.
- Projects: `syncProject`, `selectPendingProjects`, `projectRetryDelayMs`, `linkableProjectId`.
  Staff pages: `StaffPageClient.lookup` → found | not_found | no_url | failed.
- Run statistics: `createRunStats`, `recordRunError`, `mergeRunStats`, `resolveRunStatus`.
- Bank identity: `BANK_IDENTITIES` (one `BankIdentity` per source, declared in its adapter:
  name, homepage, logo page + `find` + fallback URL + backdrop); `LogoClient.fetch(identity)`
  → `FetchedLogo` (`located: page | fallback`, bytes unchecked).

## @pintell/documents

- `/fetch`: `DocumentFetcher.fetch(url)` → `ok | access_denied | unreachable | rejected`
  (SSRF-safe on every redirect hop, pinned connections, 60 MB cap); `HostThrottle`,
  `nextAttemptAt`, `statusForOutcome`, `urlKey`, `sniffFormat`.
- `/extract`: `extractDocument(bytes, { format, contentType, isolate })` → text, PDF spans
  (`p<page>_l<line>`, top-left points), page count, truncation flag. Formats: PDF (pdf.js),
  DOCX (mammoth), XLSX (own reader), DOC (`word-extractor`), XLS — binary or XML Spreadsheet
  2003 (SheetJS), HTML, text. `isolate: true` runs PDF, DOC and XLS on a worker thread
  (`runExtractionThread`: 384 MB heap, 90 s, first answer wins); text is capped at
  `maxChars` for every format. DOC and XLS are read as text only: no formula is evaluated, no
  macro or embedded file is read, nothing outside the file is opened.
- Third-party parsers, pinned exactly in `packages/documents/package.json`:
  - `word-extractor` 1.0.4 (MIT), from the npm registry; its dependencies are MIT or ISC.
  - SheetJS `xlsx` 0.20.3 (Apache-2.0), from the vendor's own tarball
    `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (integrity in `bun.lock`). SheetJS
    stopped publishing to the npm registry at 0.18.5, which carries unfixed advisories
    (CVE-2023-30533 prototype pollution, CVE-2024-22363 ReDoS); upgrade by replacing the URL
    with a newer vendor tarball, never by installing `xlsx` from npm.
- `/chunking`: `chunkSentences`, `chunkStructured(blocks, { normalise })`, `chunkPdfSpans`,
  `chunkId`. On re-index delete a source's chunks whose ordinal ≥ the new chunk count.
- `/storage`: `ObjectStore` — `putContent` (content-addressed), `getObjectStream`, `headObject`,
  `deleteObject`, `presignDownload`, `presignUpload` (signs length and type; key
  `uploads/<org>/<document>`), `verifyUpload`, `copyObject` (inside the bucket; explicit
  `overwrite`, optional source ETag; answers `source_missing` / `source_changed` /
  `target_exists` instead of throwing); `inspectStoredImage` (JPEG/PNG/WebP by header, with
  dimensions, no native decoder); `acceptLogo(bytes, { maxBytes, backdrop })` (PNG/JPEG/WebP/GIF
  as served, SVG rewritten safe with the backdrop composed; `putContent({ keyFor })` with
  `sourceLogoKey` stores it under `logos/<source>/`); `sanitizeFilename`, `contentDisposition`. Bucket lifecycle
  rules live in code (`lifecycleRulesFor`, `planLifecycle`): `bun run storage:lifecycle [--check]`.

## @pintell/ai

- Every task takes `{ model, effort, maxTokens, refusalFallback }`; default model `claude-sonnet-5-5`,
  refusal fallback on (turn off for Bedrock/Vertex/Foundry/Batches). Failures are data
  (`{ ok: false, reason }`), never exceptions, except programmer errors (`RangeError`).
- `/extraction`: `RequirementExtractor.extract()` (drafts, expert positions, evaluation
  criteria, required documents, scope summary en/uz/ru, `extractionConfidence`, `needsReview`,
  usage, cost, prompt version `v6`; the key glossary and output enum come from the active
  `requirement_keys` rows); worker helpers `prepareNoticeBody`, `planDocument`,
  `selectNoticeDocuments`, `readDocument`.
- `/chat`: `buildChatRequest`, `validateAnswer`, `ClaimStreamScanner`, `streamChatAnswer`,
  `selectPassages`, `routeQuestion`, `retrievalQuery` (a short follow-up searched with the
  question before it), cache rules (`isCacheableAnswer`: never a follow-up, a private-upload,
  degraded or record-citing answer), record builders.
- `/rerank`: `CohereReranker` behind `RERANK_BACKEND=cohere`; any failure keeps retrieval order.
- `/enrichment`: `classifyTender`, `shouldEscalateClassification`, `selectSearchProvider`
  (`auto` = Gemini or nothing), `findCompanyWebsite`, `lookUpTeamLead` (inject `isLive(url)`).
- `/embeddings`: `Embedder` interface, `GeminiEmbedder` (768 dims, unit-normalised).
- Root: `createClaudeClientFromOptions`, `estimateCost`, `streamTorRequestLetter`.

## @pintell/search

- `Retriever.search()`: dense + lexical + reference-code probe fused by RRF, scoped to public
  rows plus the asking organization's uploads; `degradedReason` when a leg is missing.
- `AnswerCache` (exact + semantic tiers, TTL checked on read), `RecordSources` for live rows.
- Indexing: `pendingSources` and `staleIndexCondition` — the one definition of a stale index
  entry, shared by the sweep and the operator re-index.
- `/similar`: representative passages and precomputed award neighbours;
  `bun run eval:representative` measures the passage choice on the live index.

## @pintell/jobs

- `QUEUES`, `queueOptions(name)` (producers), `workerOptions(queue)` (consumers), Redis prefix
  `pintell`. Producer: `enqueue(bindQueue(queue, 'extract'), 'extract-notice', input, { requestId })`
  → `{ id, deduplicated }`; `enqueueMany`. Consumer: `parseJobPayload(name, data)` (bad payloads
  fail without retries). `deduplicationId(...)`, `ENRICH_STEP_JOBS`.
- `RECURRING_SCHEDULES` + `schedulerArgs(entry)` for `upsertJobScheduler`; entries marked
  `paid: true` run only when explicitly enabled.

## @pintell/authz

- `createAuthz({ endpoint, tenantId, token, insecure, timeoutMs })`: `check`,
  `lookupEntityIds`, `lookupSubjectIds`, `writeRelationships`, `deleteRelationships`,
  `writeAttributes`, `readSchemaVersion` — names typed by `AUTHZ_MODEL` (mirrors `schema.perm`).
- `AuthzUnavailableError` → `service_unavailable`, never "allowed". `withDecisionCache` for
  short-lived caching. Write `consoleModulePlatformTuples()` at API start-up, otherwise
  super-admins open no console screen.

## @pintell/server-kit

- `parseEnv(schema)` + env fragments (core, database, redis, clerk, permify, storage, anthropic,
  gemini, sentry, posthog, telegram) + field helpers (`envList`, …). Never prints values.
- `createLogger` (credential redaction), `maskEmail`, `maskPhone`, `createRedis(url, { purpose })`
  (`queue-worker` | `queue-producer` | `cache`), `closeRedis`, `initSentry`, `createPostHog`,
  `requestId()` (UUIDv7), `withTimeout`, `TelegramNotifier`, `formatNewOrganizationMessage`.

## @pintell/i18n

- `getMessages(locale)`, `pickMessages(messages, namespaces)`, `AppMessages`, `NAMESPACES`,
  `isLocale`, `DEFAULT_LOCALE`, Uzbek month names, `upstreamValueKey`. Adding a namespace:
  `packages/i18n/README.md`. App namespaces are prefixed `web*` / `console*`.

## @pintell/ui

- Theme: in the app's `globals.css` → `@import 'tailwindcss'; @import '@pintell/ui/styles.css';`
  (no `@source` needed). Font: `Open_Sans({ variable: '--font-sans' })` on `<html>`. Dark mode is
  the `.dark` class (next-themes `attribute="class"`).
- Components: shadcn primitives, `DataTable`, `Pagination` (`getHref` + `renderLink` for Next
  `Link`), `PageHeader` (`variant="band"` = navy band), `SearchBar` (GET form), `FacetFilter`,
  `FilterChips`, `ListCard`, `KeyValueList`, `StatTile`, `EmptyState`, `ErrorState`, `SafeHtml`
  (pass a plain-text `fallback` for server HTML), `CountdownBadge`, `LocaleSelect`,
  `ThemeToggle`, `Form` + `useZodForm`, `Toaster`/`toast`, `BRAND_NAME`, `BrandMark`/`BrandLogo`.
- Tokens: `bg-canvas`, `bg-subtle`, `bg-footer`, `text-footer-foreground`, `text-heading`,
  `text-link`, `bg-navy`, `max-w-page`. Components take translated strings as props.

## @pintell/api-client

- `createApiClient({ baseUrl, getToken, fetch, locale })` → groups `health, tenders, awards,
companies, teamLeads, projects, compliance, documents, organization, savedSearches,
notifications, experts, search, chat, console`; `streamChat()` / `streamTorLetter()` (lazy async
  iterators). Errors: `ApiRequestError` (`internal_error` on a response that fails its schema,
  `service_unavailable` on network failure; aborts reject with the abort error).

## Runtime contracts between apps (delivery requirements)

- API: listens on `PORT` (4000) with global prefix `/v1`; trusts one proxy hop; CORS from
  `CORS_ALLOWED_ORIGINS`; `GET /v1/health/live` → `{ status, release }` (no-store);
  `GET /v1/health/ready` → 503 when PostgreSQL, Redis or Permify is down, and lists
  `workers: [{ release }]` and `queuesWithoutWorker` read from worker heartbeats (queue
  names are never public); SSE streams send a comment heartbeat at least every 30 s.
- Worker: consumes the queues in `WORKER_QUEUES`; serves `GET :WORKER_HEALTH_PORT/health/live`
  (default 9464); writes the heartbeat `pintell:worker:heartbeat:<instanceId>` =
  `{ release, queues, at }` with a 30 s TTL every 10 s; drains on SIGTERM; exits non-zero on
  fatal errors.
- Web / console: `output: 'standalone'` with `outputFileTracingRoot` = repository root;
  `GET /api/health` (force-dynamic, outside the Clerk/next-intl proxy) → `{ status, release }`;
  write only to `/tmp` and `.next/cache`. Env: `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_API_URL`,
  `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SENTRY_DSN`; web adds `NEXT_PUBLIC_SITE_URL`,
  `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`; console adds `NEXT_PUBLIC_WEB_URL`;
  server side `API_INTERNAL_URL`, `CLERK_SECRET_KEY`, `SENTRY_DSN`, `RELEASE`.
