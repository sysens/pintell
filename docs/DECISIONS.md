# Decisions

Architecture decision records for the rewrite. The legacy log (`pintell-old/docs/DECISIONS.md`,
D1–D71) stays the reference for _domain_ reasoning; this file records what the rewrite
changed and why. Format: context → decision → consequence.

## R1 — Modular monolith in a Bun/Turborepo monorepo

Legacy: seven Django apps importing each other's models and private helpers, two SPAs
duplicating hooks, sanitiser, i18n and tokens. **Decision:** apps (`api`, `worker`,
`web`, `console`) over packages with an enforced dependency direction
(ARCHITECTURE.md). Shared code lives once. **Consequence:** a package can only be
used through its public `exports`; cross-module reach-ins are compile errors.

## R2 — TypeScript end to end, TypeScript 6 (not 7)

TypeScript 7 (native) is released but typescript-eslint supports `<6.1`. Type-aware lint
is what enforces "no `any`" (the `no-unsafe-*` family), so the toolchain pins 6.0.x.
Revisit when typescript-eslint supports 7.

## R3 — NestJS 12 on Fastify for the API and worker

ESM, Standard Schema validation in route decorators (Zod schemas from `contracts` are
the validators), Fastify for throughput. The worker is a Nest application context with
BullMQ processors, so DI, config and logging are shared with the API.
Node 26 LTS runs Nest and Next in production (22 until November 2026: 26 became the
active LTS line on 2026-10-28, and 22 leaves maintenance in April 2027); Bun is the
package manager, script runner and TS runner for scripts. Reason: Next.js and the Nest
ecosystem officially target Node; running them on Bun is not yet a supported production
configuration.

## R4 — PostgreSQL + pgvector instead of Qdrant

Legacy kept vectors in Qdrant and rows in PostgreSQL and needed a reconciliation screen.
**Decision:** chunks and their embeddings live in PostgreSQL (`vector(768)`, HNSW).
Hybrid search (dense + FTS + reference probe) is fused by rank (RRF, k=60) — the legacy
lesson D58 kept. **Consequence:** one backup, one consistency model, one fewer service.

## R5 — Every slow or paid operation is a job

Legacy ran L3 extraction (several Claude calls, 120 s timeout each) inside the upload
request, and held a gunicorn thread per chat stream. **Decision:** uploads go straight
to R2 via presigned PUT; processing, extraction, indexing and enrichment are BullMQ
jobs; the client polls a status endpoint. Chat streams over SSE from Node, which does
not pin a thread per connection.

## R6 — Clerk for authentication, Permify for authorization

Replaces the hand-built phone/password accounts, lockout ladder, JWT rotation and the
separate session-cookie console login. Vendor companies are Clerk Organizations
(multi-seat, which the pitch promised and the legacy model could not express).
Permify models console modules, organization roles, confirmation (attribute) and
**resource ownership** — uploaded documents and the requirements extracted from them
are private to the uploading organization (fixes legacy Q13 leak).
The role list in the stack template (Admin/Principal/Teacher/Student/Parent) belongs to
another product; Pintell's roles are platform `super_admin` + runtime operator roles,
and organization `admin`/`member`.

## R7 — SSRF protection on every hop

Legacy validated only the first URL and let `requests` follow redirects into private
space. **Decision:** manual redirect handling; every hop is re-resolved and checked
against private/reserved ranges, and the connection is pinned to the checked address
(no DNS-rebinding window).

## R8 — Currency-aware verdicts

Legacy compared a EUR threshold with a USD portfolio as plain numbers. **Decision:**
money values carry a currency; comparison converts through `fx_rates` (ECB daily) or
returns `unknown` with reason `currency_mismatch`. Never a silent wrong verdict.

## R9 — Canonical requirement keys

Legacy let the model invent keys, so one criterion forked into several rows. **Decision:**
a closed vocabulary of requirement keys (seeded, extensible by operators) is offered to
the model as an enum; free keys are namespaced `other:` and grouped for review.

## R10 — Extraction output covers the technical task

The technical task's Module 1 JSON (evaluation criteria with weights, required
documents, scope-of-work summary, extraction confidence with a review queue below 0.7)
and Module 2 output (`match_score`, `hard_eligibility_pass`, `score_breakdown`,
`explanation`) are first-class tables and endpoints, not left out.

## R11 — Page-number pagination with a depth cap

DevelopmentAid-style numbered pages are kept for humans and SEO; offsets are capped
(`MAX_PAGE`) and counts are cached per filter hash, so deep-offset scans cannot be used
to load the database.

## R12 — Design language

Classic, dense, information-first layout modelled on developmentaid.org: Open Sans,
navy `#184263` headings, blue `#3B9DD4` actions, green `#8CC63F` search/open states,
dark `#07141E` footer, 4 px radii, white cards on a light grey list. No gradients,
glassmorphism or decorative illustration. One brand name everywhere (`Pintell`),
defined once in `packages/ui`.

## R13 — Upstash is optional, not the queue backend

BullMQ relies on blocking commands and many round trips; a serverless per-request
Redis is a poor fit and costly. Queues, cache and rate limits use one self-hosted
Redis (Dokploy). Upstash may front edge rate limiting in the Next apps.

## R14 — PM2 is not used inside containers

Docker (and Dokploy) already supervise and restart processes; a second supervisor inside
the container hides crashes from the orchestrator and breaks signal handling.

## R15 — Console users are Clerk accounts; the console governs access, not identity

Legacy operators were Django users the console created, gave passwords, toggled
staff/superuser and deleted (`adminpanel/access.py`, L-43). **Decision:** identity stays
in Clerk. People sign up on the public site (Clerk runs the password, MFA, bot and
rate-limit rules, and a password never passes through Pintell); the console decides what
they may do. Super-admins give operator roles, grant and revoke platform super-admin
(`platform#super_admin` in Permify; a revocation is recorded in
`users.super_admin_revoked_at`, so the `PLATFORM_SUPER_ADMIN_EMAILS` bootstrap does not
re-grant it on the next Clerk sync), and deactivate or reactivate an account (a Clerk
ban, which ends its sessions, plus the removal of its console roles, listed in the audit
entry). Nobody changes their own access, and the last super-admin is never removed; both
checks run under one lock. Deleting an account is done in Clerk, whose webhook
tombstones the mirror row, because audited history must keep its author.
Console modules stay a fixed list: each is a screen, API guards and a Permify entity id
in code, so a module added at runtime would be a name that opens nothing. Roles — the
sets of modules — are the runtime part.

## R16 — An expert photo belongs to exactly one expert

Legacy accepted any stored key for any expert, so two profiles could share a photo and
deleting one removed the other's. **Decision:** browsers upload to the staging prefix
`experts/photos/new/`; saving an expert copies the photo to `experts/photos/<expert id>/`
and deletes the staged object, and a key another expert holds is refused. The bucket
expires `experts/photos/new/` after one day (lifecycle rule), which removes abandoned
uploads; a photo is deleted only when no expert row points at it.

## R17 — Extraction offers the active key vocabulary

Keys operators create, edit or merge (R9) used to stop at the console: the prompt and
the output schema offered the fixed contracts list. **Decision:** the worker reads the
active `requirement_keys` rows before each pass; that catalogue drives the glossary in
the system prompt, the key enum of the output schema and which returned keys are kept
(anything else becomes `other:` for review). The contracts list is the seed and the
fallback when no catalogue is given. Deactivating a key (`requirement_keys.active`)
stops offering it; requirements already filed under it keep it. The prompt is cached per
catalogue, so an edit starts a new cached prefix (prompt version v6).

## R18 — Pintell consumes the IFI Aggregator through a local mirror

The bank aggregation moved to its own service, the IFI Aggregator (its DESIGN §2, §7).
Pintell's product tables (16 reference `notices`, 7 reference `documents`) and its
search and compliance joins need those rows locally. **Decision:** keep the tables and
feed them from the aggregator's change feed, applied in `seq` order with the cursor in the
same transaction, behind `MIRROR_MODE` (`off` → `shadow`, compare only → `write`).
Ownership is per column, not per overlay table: every upsert names the aggregator-owned
columns, so Pintell's own (operator and model categories, paid enrichment, manual notices,
uploads) are never touched. Documents keep Pintell's ids; `documents.ifi_id` maps the
aggregator's. A feed delete never cascades away product data: a referenced row is kept and
marked. The SDK is vendored as tarballs pinned by `overrides`, since it is not published.
**Consequence:** the switch is one variable each way, write mode cannot start while the old
ingest runs, and `packages/sources` can be deleted once write mode has run green (MIRROR.md).
