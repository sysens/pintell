# Architecture

Pintell mirrors procurement notices from multilateral development banks (World Bank,
ADB, EBRD), reads their qualification requirements with a grounded extraction
pipeline, and tells a vendor organization — in seconds — whether it qualifies, why,
and what it still has to supply.

This document is the map. Rules for writing code are in [CONVENTIONS.md](CONVENTIONS.md);
the reasoning behind each choice is in [DECISIONS.md](DECISIONS.md).

**The aggregation is moving out.** The bank syncs, backfill, document harvest and award
parsing described below now also run in the separate IFI Aggregator service. Pintell
consumes its change feed into the same tables (`MIRROR_MODE`: `off` → `shadow` →
`write`), and its own aggregation is switched off with `INGEST_ENABLED=false` once the
mirror writes: see [MIRROR.md](MIRROR.md).

## Topology

```
                         Cloudflare (DNS, CDN, WAF)
                                   │
            ┌──────────────────────┼───────────────────────┐
            ▼                      ▼                       ▼
   apps/web (Next.js)     apps/console (Next.js)     R2 (presigned GET/PUT)
   public site + product   operator console
            │  RSC fetch / TanStack Query (Bearer = Clerk session JWT)
            └──────────────────────┬───────────────────────┘
                                   ▼
                     apps/api (NestJS 12 · Fastify)  ── stateless, N replicas
                        │        │         │      │
             Clerk JWKS │ Permify│   Redis │      │ PostgreSQL 17 + pgvector
                        │ (gRPC) │ (cache, │      │ (system of record, FTS,
                        │        │  rate,  │      │  vectors, answer cache)
                        │        │  queues)│      │
                                   ▼
                     apps/worker (NestJS app context · BullMQ)  ── scale per queue
                  ingest · harvest · extract · index · enrich · notify · maintenance · mirror
                                   │
          World Bank API · ADB CMS · EBRD ECEPP · borrower links · Anthropic · Gemini
          IFI Aggregator (change feed, documents; webhooks → apps/api /v1/webhooks/ifi)
```

**Rule of the request path:** the API never waits on an upstream website, a model
call longer than a streamed chat answer, or a file download. Anything slow, paid or
retryable is a job. The API answers from PostgreSQL/Redis and hands out job ids.

## Workspaces

| Workspace             | Responsibility                                                                                                                                                                                                                          | May depend on                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `packages/contracts`  | Zod schemas + inferred types for every enum, API request/response and error envelope. The single source of truth shared by server and clients.                                                                                          | zod                                  |
| `packages/domain`     | Pure logic, no I/O: compliance expression engine (Kleene logic, JV semantics), scoring, grounding/text canonicalisation, L1 rules, tender classification, deadlines/time zones, contacts, award-text parsing, sanitiser, match scoring. | contracts                            |
| `packages/db`         | Drizzle schema, SQL migrations, client factory, query helpers, seed data.                                                                                                                                                               | contracts                            |
| `packages/sources`    | Upstream adapters (HTTP + parsing + mapping to our row shapes): World Bank notices/projects/documents/staff pages, ADB CMS, EBRD ECEPP.                                                                                                 | contracts, domain                    |
| `packages/documents`  | SSRF-safe fetcher, PDF/DOCX/HTML text + line-geometry extraction, chunkers, S3/R2 storage.                                                                                                                                              | contracts, domain                    |
| `packages/ai`         | Anthropic + Gemini clients, versioned prompts, output schemas, cost accounting, citation validation, streaming JSON parsing.                                                                                                            | contracts, domain                    |
| `packages/search`     | Hybrid retrieval in PostgreSQL (pgvector + FTS + reference probe, RRF), semantic answer cache, similar-award neighbours.                                                                                                                | contracts, db, ai, domain            |
| `packages/jobs`       | Queue names, job payload schemas, retry policies, recurring schedules — the producer/consumer contract.                                                                                                                                 | contracts, bullmq                    |
| `packages/authz`      | Permify schema (`schema.perm`) and a typed client (check, lookup, write/delete relationships).                                                                                                                                          | contracts                            |
| `packages/server-kit` | Typed env parsing, pino logger, Redis connection, Sentry and PostHog bootstrap for Node apps.                                                                                                                                           | contracts                            |
| `packages/i18n`       | Message catalogues (uz/en/ru) split by namespace; en is canonical, uz/ru are type-checked against it.                                                                                                                                   | contracts                            |
| `packages/api-client` | Fetch-based client used by both front ends; validates every response with contracts schemas; SSE parser for chat.                                                                                                                       | contracts                            |
| `packages/ui`         | Tailwind v4 theme (DevelopmentAid-style palette), shadcn/ui primitives, composites (data table, facet filter, key-value list, empty/error states).                                                                                      | react, radix-ui                      |
| `apps/api`            | HTTP API `/v1/*`. Auth (Clerk), authorization (Permify), validation (Zod via Nest 12 Standard Schema), rate limiting, caching, job dispatch, SSE chat.                                                                                  | all server packages except `sources` |
| `apps/worker`         | BullMQ processors and recurring schedulers. Owns every upstream request and every paid model call except the interactive chat stream.                                                                                                   | all server packages                  |
| `apps/web`            | Next.js 16 App Router: public tender pages (SSR, SEO), vendor product, i18n routing (`/[locale]`).                                                                                                                                      | ui, i18n, api-client, contracts      |
| `apps/console`        | Next.js 16 operator console (noindex). Screens gated by Permify console modules.                                                                                                                                                        | ui, i18n, api-client, contracts      |

Front ends never import `db`, `domain`, `ai` or any server package: everything they
show comes through the API, typed by `contracts`.

## Identity and authorization

- **Authentication — Clerk.** Users sign in with e-mail or phone. A vendor company is a
  **Clerk Organization** (multi-seat). The API verifies the Clerk session JWT
  networklessly (JWKS cached) and reads `sub` (user) and the active organization.
- **Mirror.** Clerk webhooks (`user.*`, `organization.*`, `organizationMembership.*`),
  verified with Svix, keep `users`, `organizations`, `organization_members` in sync and
  write the matching Permify relationships. A new organization starts `pending` and
  the operators are notified (Telegram + console queue).
- **Authorization — Permify.** One tenant. The model (`packages/authz/schema.perm`):
  - `platform#super_admin` opens everything in the console;
  - `console_role#member` → `console_module#granted` decides each console screen;
  - `organization#admin|member` + attribute `confirmed` decides product access;
  - `document#owner @organization` makes uploaded documents private to their owner
    (the legacy system leaked them to every vendor);
  - `vendor_profile`, `conversation`, `saved_search` are owned by an organization or user.
- **Roles.** Platform: `super_admin`, plus operator roles created at runtime (each a set
  of console modules). Organization: `admin`, `member`. The legacy phone/password
  accounts, lockout ladder and JWT rotation are replaced by Clerk (bot protection,
  rate limiting, MFA, session revocation are provided there).

## Data model (PostgreSQL 17 + pgvector)

Grouped by module under `packages/db/src/schema/`:

- **tenders** — `notices` (upstream id PK, source, dates incl. resolved `deadline_at`,
  countries[], category/subcategory/audience with source+confidence, sanitised body,
  generated `search_vector`, the opportunity model below), `projects` (any bank,
  keyed by its own number), `project_documents`, `contract_awards`,
  `award_bidders` (one row per bidder × role, normalised `name_key` for company roll-ups),
  `company_aliases` (which name keys are one firm, below),
  `team_leads`, `sync_runs`, `backfill_partitions`, `fx_rates`; `mirror_state` and
  `mirror_discrepancies` for the IFI Aggregator mirror (MIRROR.md), and
  `notices.upstream_deleted_at` for a notice the feed deleted that the product still uses.
- **documents** — `documents` (content-addressed by sha256; `ifi_id` maps a row to the aggregator's id; `origin` mirrored / uploaded /
  captured, `owner_organization_id` for uploads, `source_key` + `source_version` for
  captured files, R2 `storage_key`, status + retry bookkeeping), `notice_documents`,
  `document_texts`, `document_spans` (PDF line geometry for highlights).
- **compliance** — `extraction_runs`, `requirements` (expression tree JSONB validated by
  the domain schema, grounding, importance, `confidence`, `review_status`,
  `owner_organization_id` when extracted from a private upload), `expert_positions`,
  `evaluation_criteria`, `required_documents`, `notice_summaries`, `vendor_profiles`,
  `declarations`, `compliance_scores` (cache only).
- **radar** — `notice_radars` and `project_radars` (results JSONB validated on write and
  read, `rules_version`, computed time), `project_isr_reports` (each project's
  Implementation Status and Results Reports as parsed), `panel_cases` (the Inspection
  Panel register), `notice_estimates` (cost estimates from the Bank's API): see
  [RADAR.md](RADAR.md).
- **retrieval** — `chunks` (text, offsets, page, `embedding vector(768)`, tsvector),
  `indexed_sources`, `answer_cache`, `similar_awards`, `chat_conversations`, `chat_messages`.
- **accounts** — `users`, `organizations`, `organization_members`, `quota_policy`,
  `token_usage` (atomic reserve/settle), `saved_searches`, `notifications`, `audit_log`.
- **experts** — `expert_types` (2-level taxonomy), `expert_categories`, `terms`
  (one table for the six vocabularies, keyed by kind), `experts` + dated profile rows.

pgvector replaces Qdrant: one store, transactional consistency between rows and
vectors, filtered ANN (HNSW, iterative scans) and hybrid ranking in one query.

### One firm, many spellings

A supplier has no identity upstream but the name each bank printed, so one firm
arrives several ways: "ADAY GRUP İNŞAAT" and "ADAY GROUP INSAAT", "ООО «КБМ»" and
"OSOO KBM", "LLC ENCON" and "ENCON LLC". `award_bidders.name_key`
(`companyNameKey`) folds only case, accents and punctuation; `company_aliases` maps
the other keys of a firm to the firm's key (its most printed spelling's), and a key
without a row is its own firm. The company roster, a company's page and award
history, partner suggestions and the company radar all group and read through it
(`apps/api/src/modules/companies/firms.ts`), so any spelling's slug opens the
firm's page, and the awards feed's company search (`q`) finds a bidder by any
spelling of its firm.

`mergeFirms` (`@pintell/domain/tenders`) decides. Two spellings are one firm when
their cores match — Cyrillic written in Latin, Cyrillic letters inside Latin words
read as Latin, accents and the Turkish dotless i folded, "&" read as "and", the
letters transliterations disagree on merged (kh/h/x, q/k, w/v), GRUP/GROUP and
SERVIS/SERVICE read as one word, a Turkish name's trade-register short forms
written out ("İNŞ. TAAH. TİC. VE SAN. A.Ş." = "İNŞAAT TAAHHÜT TİCARET VE SANAYİ
ANONİM ŞİRKETİ", `firm-turkish.ts`), and one legal form dropped at the start
("LLC", "ООО", "OSOO") and any at the end ("Co., Ltd.") — and nothing says they
differ:

- known countries must share one (an EBRD address reads as its last part); "KPMG
  LLC" in Belarus and "KPMG SA" in Morocco stay two firms;
- dropped legal forms must exist in a common jurisdiction: "Alstom Grid GmbH" and
  "Alstom Grid SAS" stay two even when one has no country;
- a core of one word under five letters ("AVT", "KBM") joins only with a country on
  both sides;
- a spelling without a country joins only when its core names one firm.

Word order is never reordered, a joint venture is never its lead firm, and forms
inside a name stay ("Strabag AG and Strabag d.o.o."). The `merge-companies` job
(`maintenance` queue) rebuilds the table whole: the mirror queues it after award
changes, and it runs daily at 05:07 UTC. Measured on production's 16,613 keys on
2026-12-02: 957 firms of 2,168 keys, leaving 15,402 companies; 53 groups of
matching cores were kept apart (42 by country, 2 by legal form, 9 short names
without a country on one side).

## Universal opportunity model

Pintell will cover about ten banks, so nothing past an adapter knows which bank a
notice came from. **Bank-specific code lives only in `packages/sources/src/<bank>/`**;
contracts, the database, the worker, the API and compliance hold one model that
every adapter fills. There is no `source === 'adb'` branch outside an adapter.

What an adapter states, per notice (`SourceNotice`, `packages/sources/src/types.ts`):

| Fact                                                                                                                                                         | Where it is stored                                                                        | Contract                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Opportunity kind: `current`, `upcoming` (announced, not open), `potential` (forecast)                                                                        | `notices.opportunity_kind`                                                                | list `kind` (filter `kind`)                             |
| Sectors: Pintell keys (`SECTORS`, 13) mapped by the adapter, plus the bank's own labels                                                                      | `notices.sectors` (enum array, GIN), `notices.sector_labels`                              | list `sectors` (filter `sector`), detail `sectorLabels` |
| Budget, and whether it is an estimate or a ceiling                                                                                                           | `notices.estimated_value`, `currency`, `budget_type`                                      | list `budget`                                           |
| Submission, cost estimate, evaluation scheme, key positions, apply channel, engagement, contract type, eligibility, ToR summary (`opportunityDetailsSchema`) | `notices.opportunity` (JSONB, validated on write and read)                                | detail `opportunity` (members only)                     |
| Files and cited pages, each with a role (`DocumentKind`: notice, tor, rfp_section, proposal_template, bidding, project_doc, esrs, reference_link, other)     | `documents` + `notice_documents`                                                          | `GET /v1/tenders/:id/documents`                         |
| Projects as the notices state them, and as the bank's registry states them (`SourceProject`)                                                                 | `projects` (`source`, `description`, `sector_keys`, `contact_email`), `project_documents` | project summary                                         |

A fact the bank does not publish is null or an empty list — never guessed.
**The bank's own form wins over extraction**: where `opportunity.evaluation` or
`opportunity.positions` exist, `GET /v1/tenders/:id/summary` and `/experts` answer
from them (`origin: 'source_form'`, layer L1) instead of the AI-extracted rows,
which keep `origin: 'extracted'` everywhere else. Extraction reads Part A (scored
firm criteria: part, max points, a per-criterion pass mark, the evidence asked for)
and Part B (key personnel: minimum qualifications, person-months, scored or
pass/fail) into `evaluation_criteria` and `expert_positions`.

**Sectors a notice does not state are its project's**: a notice with no sector
labels of its own (the World Bank publishes none on notices) takes its project's
`sector_keys` (`inheritProjectSectors`, on every notice and project write);
labels a bank files the notice under (ADB's sector filter) always stay.

**Kinds**: `current` is open for submissions; `upcoming` is announced but not yet
open (World Bank General Procurement Notices); `potential` is expected from a
project not yet approved (World Bank pipeline projects, `WB-PIPELINE-P…`, read daily
by `sync-worldbank-pipeline` and removed once the pipeline drops them or the project
has notices of its own). `GET /v1/tenders?view=forecasting` lists upcoming and
potential newest first; `view=job_board` lists current calls for individuals,
soonest deadline first; an explicit filter or sort overrides the view.

**Compliance sections**: every requirement row says where it was read
(`section`: `notice` for the notice body or a notice document such as the EOI,
`tor` for the ToR and the documents read with it), and `torHeld` says whether a
ToR was read at all, so the page can show the two apart and say when compliance
covers the EOI alone. `RFP_IN_TOR_COMPLIANCE` (on by default; worker and API read
the same variable) decides whether RFP sections are read and shown as ToR; one
ranking (`complianceDocumentRank`) orders documents for selection and extraction.

Documents come in three origins. `mirrored`: found by URL and fetched by the
harvest queue. `uploaded`: an organization's private file. `captured`: downloaded
by the adapter inside the bank's own session (ADB serves files only through a
signed form post), stored content-addressed at once and identified by
`documents.source_key`; `source_version` (the bank's last-updated date) lets the
next read skip an unchanged file. A `reference_link` (a policy or project page the
tender cites) is recorded but never fetched.

### What an adapter does

1. Walk the bank's listing politely (one paced HTTP client per upstream, retry
   policy per upstream) and yield `NoticeBatch`es: notices to write, unchanged ids,
   country and sector corrections, and the projects the notices state.
2. Map each notice to `SourceNotice`, including `opportunity` (`PLAIN_OPPORTUNITY`
   when the bank states none of it) and `attachments` with their `DocumentKind`.
3. Map the bank's sector labels with its own table (`mapSectors(labels, TABLE)`);
   an unknown label maps to no key.
4. Hand files that exist only in-session to the host's `CapturedFileStore` as they
   are downloaded; attach public files and pages by URL.
5. Optionally, implement `ProjectRegistry.mirror(due)` for the bank's project
   registry; the worker asks it for projects due a refresh after each walk.
6. Declare the bank's `BankIdentity` (`<bank>/identity.ts`, see "Bank logos").

The worker's `SyncListingHandlers` + `ListingExtras` write all of it the same way
for every listing source; the API reads the stored columns only.

### Notices entered by hand

Operators add a tender Pintell has not mirrored yet in the console
(`POST /v1/console/notices`; edit and delete with `PUT`/`DELETE`, manual rows
only). Title and country are required; every other column of the model is
optional. `notices.provenance` is `manual` (`feed` for everything a sync wrote,
and no sync ever changes it), `created_by_user_id` names the operator, and a
funder we do not sync is `source = 'other'` with its name in `funder_name`.
`SYNCED_SOURCES` lists the banks with syncs, logos and freshness figures;
`NOTICE_SOURCES` is the wider list of funders a notice may name.

Given a synced bank and its own notice number, the notice takes the id that
bank's adapter writes (`noticeIdForBankNumber`, the rule the adapters use too),
so the next sync updates the same row: the bank's data replaces the fields and
the row stays `manual`. Without a number the id is `MAN-` plus ten Crockford
base32 characters. The row is built like a sync write (sanitised body, resolved
deadline, content hash) and handed on through the same follow-up plan
(`planNoticeFollowUps` + `dispatchNoticeFollowUps`), plus classification when
the direction is left `unknown`. Document links register as mirrored documents;
operator uploads use the vendor upload pipeline but are stored as public
`captured` documents keyed `console:<id>` under `uploads/console/`.

### Adding bank #4

1. `packages/sources/src/<bank>/`: config (`resolve<Bank>Config`), client, parsers
   with `__fixtures__` captured from the live site (e-mails scrubbed), mapper to
   `SourceNotice`, a sector table, and a walk yielding `NoticeBatch`es. Add the
   export path to `packages/sources/package.json`.
2. `NOTICE_SOURCES` and `SYNCED_SOURCES` get the bank's key (contracts enum →
   generated migration → `enums.source`/`sourceShort` labels in uz/ru/en), and
   `BANK_NOTICE_ID_PREFIXES` its id prefix.
3. The worker: a client in `Upstreams`, a handler method beside `adb()`/`ebrd()`
   that calls the walk through `#run`, a job and schedule in `packages/jobs`.
4. Its `BankIdentity` joins `BANK_IDENTITIES` (`packages/sources/src/logos/`); the
   weekly logo refresh then stores its logo, and a compile error names a missing one.
5. Nothing in the API or the front ends changes: they already render the model.

ADB is the reference implementation: `packages/sources/src/adb/` reads all six
CSRN tabs (Profile, Terms of Reference, Cost Estimate, Data Sheet, Evaluation
Criteria, Attachments), captures the ToR, RFP sections and proposal templates in
the session, walks the listing's country and sector filters, and mirrors projects
from ADB's IATI activity files (`www.adb.org/iati/…`). Projects absent from IATI
are read from ADB's public Project Data Sheets in a scoped Chromium process,
because those pages sit behind a browser challenge for plain clients. It
syncs every five minutes, so a routine tick reads the listing pages alone: tabs
and files only for a new, moved or week-old notice, and the filters (about 60
requests) only when a new or moved notice needs them (`walkAdbNotices`). A CSRN
has a stable permalink (`OA.jsp?OAFunc=XXCRS_CSRN_PROFILE_PAGE&csrnKey=<64 hex>`),
but the key is printed only on www.adb.org; the apply channel therefore sends the
vendor to the CMS portal with the notice title to find it by (`deepLink: false`).

### Bank logos

Each adapter declares its bank's `BankIdentity`: name, homepage, and where its
logo lives — a page whose markup names the file (`find`, so a redesign that moves
it is followed), a fallback URL, and, for a mark published only in white, the
backdrop colour the bank shows it on. The square mark is taken, since the tile is
square: the World Bank globe (the homepage icon), ADB's header mark on the CMS pages
the walk already reads (www.adb.org challenges plain clients), and EBRD's white
header mark composed onto its header navy.

`refresh-source-logos` (ingest queue, Mondays 03:13 UTC, or
`POST /v1/console/actions/source-logos`) fetches each logo with `LogoClient`,
decides by the bytes what it is (`acceptLogo`: PNG, JPEG, WebP, GIF, or an SVG
rewritten by `svgLogo` without scripts, handlers, embedded documents, animation or
outside references), stores it content-addressed under `logos/<source>/`, and
records it in `source_logos`. A bank that fails keeps its last good logo. The API
serves it at `GET /v1/sources/:source/logo` (public, cached for a day, with a CSP
that keeps an SVG inert when opened directly), and the web's `FunderMark` tile
shows it, or the bank's abbreviation until one is stored.

## Queues (BullMQ on Redis)

| Queue         | Jobs                                                                                                                                                                                                                           | Concurrency / limits                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `ingest`      | `sync-worldbank`, `sync-adb`, `sync-ebrd`, `backfill-slice`, `sync-project`, `refresh-fx`, `refresh-source-logos`                                                                                                              | 1–2, per-source rate limiter; schedules offset so sources never collide |
| `harvest`     | `discover-links`, `fetch-document`, `process-upload`                                                                                                                                                                           | 4, per-host delay, exponential retry                                    |
| `extract`     | `extract-notice` (L1→L2→L3), `extract-upload` (L3 on a private document), `summarise-notice`, `extract-pending` (sweep)                                                                                                        | 2, token budget per run                                                 |
| `index`       | `index-notice`, `index-document`, `compute-neighbours`, `index-pending` (sweep), `warm-vector-indexes`, `reindex-scope` and `recompute-neighbours` (operator, batch-chained)                                                   | 2, embedding rate limit in texts/minute                                 |
| `enrich`      | `classify`, `parse-awards`, `sync-projects` (sweep), `enrich-websites`, `enrich-team-leads`, `radar-project`, `radar-notices`, `radar-sweep`, `refresh-panel-cases`                                                            | 1                                                                       |
| `notify`      | `operator-new-organization`, `contact-request` (the closed site's contact form), `saved-search-digest`, `deadline-reminder`                                                                                                    | 5                                                                       |
| `maintenance` | `prune-out-of-scope` (operator, dry run first), `expire-answer-cache`, `recompute-scores`, `reclaim-token-reservations` (hourly, always on), `merge-companies` (daily and after award changes), `backfill-fx` (operator, once) | 1                                                                       |
| `mirror`      | `mirror-pull` (every 2 min and on webhook, when `MIRROR_MODE` is not `off`), `mirror-document-bytes`                                                                                                                           | 1, one puller across replicas (lease)                                   |

A worker process consumes the queues listed in `WORKER_QUEUES`, so heavy queues can be
scaled on their own replicas. Recurring work uses BullMQ **job schedulers**
(`upsertJobScheduler`) registered idempotently at boot.

While PostgreSQL does not answer, the driver rejects every query at once. A job that
fails then keeps its slot until the database answers again (`runtime/database-hold.ts`),
so an outage costs one attempt per slot and the queue keeps the rest of its jobs.

## Request path performance

- Public tender pages are server-rendered and cached at the edge (`s-maxage` +
  `stale-while-revalidate`); member data is `private, no-store`.
- Lists use numbered pages with a depth cap (`MAX_PAGE`) and counts cached in Redis per
  filter hash; hot aggregates (facets, stats) are cached with short TTLs and tag
  invalidation after each sync.
- Every filter used by the UI has an index; text search uses a stored generated
  tsvector with a GIN index; vector search uses HNSW with filters.
- Chat streams over SSE from a non-blocking Node process — thousands of open streams
  cost file descriptors, not threads.
- Uploads go browser → R2 directly with a presigned PUT (size and type bound into the
  signature); the API only records the intent and queues processing.
- Per-organization token budgets are enforced with an atomic reserve/settle on
  `token_usage`, so concurrent requests cannot overshoot.

## Observability

pino JSON logs with a request id propagated to jobs; Sentry for errors and traces in
all four apps; PostHog for product analytics (front ends) and server events
(organization lifecycle). `/v1/health/live` and `/v1/health/ready` (DB, Redis, Permify)
for the orchestrator; queue depth and failure counts exposed to the console.

## Environments and delivery

- Local: `docker-compose.dev.yml` (PostgreSQL+pgvector, Redis, MinIO as R2, Permify) +
  `bun run dev`. MinIO is Bitnami's frozen `bitnamilegacy/minio:2025.4.22`, because MinIO
  removed its images from Docker Hub and quay.io in 2026; it gets no updates, so it is a
  local stand-in only (production stores objects in R2).
- CI (GitHub Actions): install → typecheck → lint → test → build → Docker images, on
  every pull request and push to `main`.
- CD: Dokploy pulls the images; `staging` deploys from `main`, `production` from tags.
  Migrations run as a one-off job before the new release takes traffic
  (expand → migrate → contract; no destructive migration in the same release as the
  code that stops using a column).
