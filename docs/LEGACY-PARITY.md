# Legacy parity checklist

Every capability of `pintell-old` and where it lives now. A row is ticked only when the
feature works end to end and is covered by tests. "Fix" notes the legacy defect the new
implementation must not repeat.

## Ingestion (packages/sources · apps/worker `ingest`)

- [x] L-01 World Bank notices sync, content-hash skip, focus-country filtered requests — sources/worldbank, worker ingest
- [x] L-02 World Bank archive backfill by partitions (recent / country / country×method), 100k offset cap, lease lock, resume — worker ingest
- [x] L-03 ADB CSRN scraper (OA Framework postbacks, MAC token by length, country facet walk, Manila deadlines, two-tier listing hash, profile refresh) — sources/adb. Beyond legacy: all six CSRN tabs into the universal opportunity model, ToR/RFP/template files captured in-session, sector facet, projects mirrored from ADB's IATI files — **Fix: legacy read the Profile tab only and kept attachment titles without the files**
- [x] L-04 EBRD ECEPP scraper (single listing, detail pages, UK time, non-aggressive retry) — sources/ebrd
- [x] L-05 World Bank projects + WDS documents + ESRS pick; retry/backoff bookkeeping; on-demand project sync from the read path — sources/worldbank, worker
- [x] L-06 World Bank staff (team lead) page scraping — sources/worldbank
- [x] L-07 Focus country groups (cis_plus etc.), `prune-out-of-scope` with safety gates — domain/tenders, worker maintenance
- [x] L-08 Sync run audit trail, per-source status — db, console
- [x] L-09 Deadline instant resolution (country zone, multi-zone approximation, source zones, end-of-day fallback) — domain/tenders

## Classification & enrichment

- [x] L-10 Weighted keyword classifier with word-boundary matcher, procurement group overrule (CS/GO/CW), method hints — domain/tenders
- [x] L-11 Consulting subcategory (multilingual) and firm/individual audience — domain/tenders
- [x] L-12 AI escalation below confidence threshold, separately gated; protected sources (`ai`, `manual`) — ai + worker enrich
- [x] L-13 Category review round-trip (export/import) for operators — console + api
- [x] L-14 Award text parser (two templates, three bidder roles, JV members, anonymous individuals, parser versioning + re-parse) — domain/tenders, worker enrich
- [x] L-15 Winner website enrichment with liveness check; team-lead enrichment (pattern vs verified e-mail) — ai/enrichment, worker enrich
- [x] L-16 ESRS contact-point extraction; three-tier contacts (notice / body / bank) — domain/tenders
- [x] L-17 TOR / bidding link discovery from notice bodies — domain/tenders

## Documents (packages/documents · worker `harvest`)

- [x] L-18 Harvest linked documents: Drive/Docs export rewrite, magic-byte sniffing, access-wall detection, size cap, per-host delay, retry backoff — **Fix: redirect SSRF**
- [x] L-19 PDF/DOCX(+tables)/XLSX/HTML/text extraction, NUL stripping, text cap — documents/extract
- [x] L-20 Content-addressed storage — **now R2**
- [x] L-21 Vendor upload (file or URL) — **Fix: private to the organization, processed as a job, direct-to-R2 upload**

## Compliance (domain/compliance · ai · worker `extract` · api)

- [x] L-22 Expression engine: scalar/count/exists/all/any/not, Kleene logic, JV modes, Decimal math — **Fix: currency-aware**
- [x] L-23 L1 deterministic rules (turnover, liquid assets, similar contracts, bid security)
- [x] L-24 L2 notice-body extraction with worth-asking gate; L3 document extraction (whole doc ≤ 400k chars, else scored chunks, EN+RU markers, ≤3 docs)
- [x] L-25 Grounding by exact canonical match; `not_found` never reaches a vendor
- [x] L-26 Expert positions (role enum from taxonomy) extracted in the same call
- [x] L-27 Importance levels, uz/ru labels, weighted readiness score + ceiling, statuses unrated/blocked/incomplete/eligible
- [x] L-28 Vendor profile (scalars + record collections, three-state), declarations overriding verdicts
- [x] L-29 Source viewer: PDF line spans + exact-match highlights, text ranges fallback, best-source choice
- [x] L-30 "Already read" logic incl. new-document-since-run re-extraction, attempt cap, auto-extract for open focus notices
- [x] L-31 **New:** evaluation criteria (+weights), required documents, scope summary, extraction confidence + review queue (TZ Module 1)
- [x] L-32 **New:** match score 0–100 with breakdown (sector, experience, geography, financial) + explanation (TZ Module 2)
- [x] L-33 **New:** canonical requirement keys

## Retrieval & chat (packages/search · ai/chat · api)

- [x] L-34 Sentence chunking for the archive, structural chunking (headings/tables) for uploads, PDF chunks with page geometry
- [x] L-35 Hybrid search: dense + lexical + reference-code probe, RRF; lexical-only degraded mode shown to user
- [x] L-36 Chat with citations by passage index (invalid indices dropped and counted), language follows question, live "record" sources
- [x] L-37 Semantic + exact answer cache; never caches record-citing or degraded answers
- [x] L-38 Conversations (list, rename, delete, older-message pagination), SSE streaming with stages
- [x] L-39 Similar awards: representative passage (rarity × topicality), award-only filter, precomputed neighbours
- [x] L-40 Monthly token quota per organization — **Fix: atomic reserve/settle**
- [x] L-41 Optional reranker seam and fast/deep model routing (off by default)

## Accounts & console

- [x] L-42 Registration → operator review (pending/confirmed/rejected) → product access; Telegram notice to operators
- [x] L-43 Console RBAC: modules, runtime roles, users; self-lockout guards — **now Permify**
- [x] L-44 Console dashboard (totals, freshness, per-year histogram, top facets, sync health, archive progress)
- [x] L-45 Sync runs, backfill partitions (rescan/reset/run), manual triggers for sync/backfill/enrich/extract
- [x] L-46 Compliance status (active open notices read/pending/stalled, recent runs)
- [x] L-47 Explorer drill-down project → notice → document → requirement; requirements audit
- [x] L-48 Notices view with raw/sanitised/rendered body and re-sanitise action
- [x] L-49 Index status (rows vs vectors, stale, failed)
- [x] L-50 System status (DB, cache, queues, config summary)
- [x] L-51 Organization/account management, quota policy, per-org overrides, question history

## Experts (api · console · web)

- [x] L-52 Taxonomy (5 families / 36 roles), 15 categories (deactivate, never delete in use)
- [x] L-53 Expert CRUD with photo (R2), rich-text experience (sanitised), education, languages (CEFR), organizations, certificates
- [x] L-54 Six shared vocabularies with get-or-create, facet counts under current filters
- [x] L-55 Directory filters (role, family, category, terms, degree, language+level, min experience, text) and duplicate detection (canonical LinkedIn refuses a copy; a shared name key only warns, since two experts can share a name)
- [x] L-56 Tender expert panel: required positions + directory candidates

## Public product (apps/web)

- [x] L-57 Tender list (filters in URL, focus feed, stats, archive progress), tender detail (countdown, contacts, TOR panel, project documents, awards, similar winners)
- [x] L-58 Compliance page (requirements + source pane, readiness meter, declarations, uploads)
- [x] L-59 Awards feed, companies roster + detail, team-lead page
- [x] L-60 Search page and chat page (thread rail, streaming, citation dock)
- [x] L-61 Vendor profile editor
- [x] L-62 uz/en/ru, light/dark theme
- [x] L-63 **New:** saved searches + alerts, notifications, recommended tenders, ToR request letter draft, JV partner suggestions, organization members

## Delivery

- [x] L-64 CI on pull requests and main; typecheck, lint, tests, build, images
- [x] L-65 Deploy with migration step, health checks, image version readback, rollback — **Fix: staging environment**
- [x] L-66 Backups (DB daily, R2 lifecycle), log caps, memory limits
- [x] L-67 Evaluation goldset (15 notices) carried over with a grounding-rate script

## Second audit (2026-09-25)

An independent inventory of the legacy backend (about 164 capabilities) and both legacy UIs
(32 pages, about 297 capabilities) against this repository found behaviours the rows above
did not name. All are now carried over and tested:

- [x] L-68 Chat: short follow-up searched together with the question before it; at most 100
      conversations per user; passages still returned without a model (`model_unavailable`);
      cached answers served past the monthly quota; non-streaming `POST /v1/chat`; starter
      questions; floating chat widget scoped to the current tender — **Fix: the shared answer
      cache never stores an answer read from an organization's private upload**
- [x] L-69 Search `subcategory` / `sourceType` filters and chat `category` scope
- [x] L-70 Tender list: focus feed by default with `?focus=false` archive, per-mode stats,
      archive progress bar, search as you type; filters by team lead, project status/agency/amount,
      has project/deadline, notice status, country contains; team-lead list
- [x] L-71 Compliance: evaluation trace ("show working"), coverage and disclaimer, "assessed as",
      "read from" strip with open-in-new-tab and an explicit missing-ToR line; bid-security profile
      field
- [x] L-72 Similar winners: passage opens in the citation dock, other bidders with roles,
      upstream link; project documents grouped (current, superseded, administrative) with language
- [x] L-73 Operator actions: prune out of scope (dry run first, keep blobs), forced ADB/EBRD
      profile refresh, sync narrowed by country/method/rows/pages, next backfill slice, harvest and
      classification triggers with coverage reports, re-index and neighbour recompute, initial sync
      on an empty database, env-tunable schedules and limits
- [x] L-74 Console accounts: pending queue by default, row and bulk confirm/reject, reviewed-by,
      last active, super-admin grant/revoke and user deactivation with lockout guards (R15)
- [x] L-75 Console records the Django admin exposed: extraction-run history, expert positions,
      awards with bidders, project and team-lead profiles, vendor profile; explorer scope toggle,
      project documents, document/requirement/notice filters
- [x] L-76 Summary review queue for low-confidence summaries, criteria and required documents;
      console-created requirement keys reach extraction, keys can be deactivated
- [x] L-77 Expert photos: copied to the expert's own key server-side, never shared between
      experts, verified as JPEG/PNG/WebP by header; facet `id=` keeps chosen values named
- [x] L-78 Token reservations itemised and reclaimed exactly by an hourly sweep
- [x] L-79 Storage lifecycle as code, weekly object backups with restore, CI integration tests on
      PostgreSQL, whole-database grounding report, representative-passage evaluation;
      **Fix: the PostgreSQL driver no longer crashes a process when the database restarts**
      (postgres.js 4; `scripts/postgres-restart-probe.mjs` is the test)

Open, waiting for a product decision:

- [ ] L-80 Import of legacy data (expert directory, manual category overrides, accounts, chat
      history, harvested files of closed tenders)
- [ ] L-81 Phone-number sign-in (legacy accounts signed in with phone and password; Clerk has
      e-mail enabled; SMS is a paid Clerk feature)

Not carried over, by decision: the `local` reranker (a model loaded inside the Django process,
nothing to call over HTTP); "limit 0 = unlimited" quotas (limits are explicit now); console user
creation and passwords, and editable console modules (R15).
