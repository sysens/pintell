# The IFI Aggregator mirror

Pintell's bank aggregation (syncs, pipeline, archive backfill, project syncs, FX,
sanctions, document discovery and fetching, award parsing) now lives in the
[IFI Aggregator](https://github.com/sysens/ifi-aggregator), a private service that serves
it to registered consumers: every response is a JWE sealed to the caller's key, clients
authenticate with OAuth 2.0 client credentials and `private_key_jwt`, and `@ifi/sdk` does
all of it. Pintell becomes a consumer (aggregator DESIGN §7). It keeps **local copies of
the aggregate tables**, because 16 product tables reference `notices` and 7 reference
`documents`, and search, compliance and the console join them locally. The copies are
fed by the aggregator's **change feed** (`GET /v1/changes`, `GET /v1/changes/head`) and
nudged by **signed, encrypted webhooks** (`changes.available`).

This document is the design, the data ownership rules, and the rollout. Code: the worker's
`apps/worker/src/processors/mirror/`, the API's `apps/api/src/modules/mirror/`, the env
fragment and client factory in `packages/server-kit` (`env/mirror.ts`, `ifi-client.ts`).

## Modes

`MIRROR_MODE` (API and worker read the same variable) makes the switch gradual and
reversible:

| Mode     | What runs                                                                                                                                                                                                       | Writes                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `off`    | Nothing. The default: merging this changes nothing in production.                                                                                                                                               | —                                                   |
| `shadow` | The feed is pulled on schedule and on webhook, the cursor persisted, and every change **compared** with the rows Pintell's own ingest stored. Pintell's ingest keeps running unchanged.                         | `mirror_state`, `mirror_discrepancies` only         |
| `write`  | The feed is **applied** to the local tables and Pintell's follow-ups are planned where its ingest planned them. Requires `INGEST_ENABLED=false`: the worker refuses to boot with `MIRROR_MODE=write` otherwise. | The aggregate tables, `mirror_state`, discrepancies |

`INGEST_ENABLED=false` is the one switch that stops Pintell's own aggregation: it removes
the schedules of every job in `AGGREGATE_JOBS` (`packages/jobs/src/aggregate-jobs.ts`: the
bank syncs, pipeline, backfill, `sync-project(s)`, `refresh-fx`, `refresh-sanctions`,
`discover-links`, `parse-awards`), skips the first-boot sync, and makes the worker complete
any such job that still arrives (an operator's console button, a job left in Redis) as
`skipped: ingest_disabled`. Pintell keeps `refresh-source-logos` (the aggregator serves logo
metadata, not the bytes), `fetch-document` (vendor URL submissions and an operator's
manual-notice links) and `classify` (model escalation; it never overwrites the feed's rules).

## How a pull works

`mirror-pull` runs on its own `mirror` queue (concurrency 1). A dedicated queue rather
than a job on `ingest`: `ingest` runs one job at a time and an ADB walk holds it for
minutes, which would stall the feed in shadow mode, and the queue outlives the ingest it
replaces. Triggers: the schedule every `MIRROR_INTERVAL_MINUTES` (default 2, the
fallback), a verified webhook (debounced 2 s), and its own continuation.

1. **One puller**: a Redis lease (`mirror-pull`, 2 min, renewed) across replicas.
2. **Position**: shadow mode starts at the feed head (`changes.head`); it compares what
   changes from then on. Write mode never resumes from a cursor shadow mode produced
   (`mirror_state.cursor_mode`): that cursor moved past changes that were only compared.
   It **re-seeds** first (below).
3. **Read** `changes.page({ cursor, limit: MIRROR_BATCH_LIMIT })` until `hasMore` is false
   or `MIRROR_RUN_BUDGET_SECONDS` is spent; a pull cut short queues a continuation once its
   lease is free.
4. **Each page**: write mode applies the batch in `seq` order and stores the cursor in
   **the same transaction** (a crash replays at most one batch; every write is an upsert to
   the feed's current state or a delete, so a replay changes nothing). Shadow mode compares,
   records the differences, then stores the cursor.
5. **410 Gone** (the cursor is older than the 30-day retention): shadow mode notes a
   `feed/cursor/gap` difference and restarts at the head; write mode re-seeds from the lists
   with `updatedSince` = the last time it was caught up, less an hour.
6. **Failures**: the SDK retries `429/502/503/504` and network errors with its backoff;
   anything else fails the job, is recorded on `mirror_state.last_run_*` in words an operator
   can act on (`integrity check failed (…): check the client keys and the host clock`,
   `aggregator answered 403 …`), and the next tick retries from the stored cursor.

**Re-seeding** (aggregator DESIGN §5.5): take the head cursor, read every list
(`notices`, `projects`, `awards`, `fx-rates`, `sanctions`, with `updatedSince` when known),
fetch each item's detail (and each document's text that Pintell lacks), apply page by page
with the list cursor in the same transaction, and only then make the head the cursor. A
seed survives restarts (`mirror_state.seed_*`); an expired list cursor restarts its list.

## Data ownership

Only aggregator-owned columns are ever written; every upsert names its columns.

| Table                   | The feed writes                                                                                                                                                                                                                                  | Pintell keeps                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `notices`               | Every published fact (type, status, dates, planned opening, deadline, countries, a regional notice's `region_label`, project, contact, the notice's own page `source_url`, sanitised body, budget, opportunity model, sectors), `last_synced_at` | `provenance`, `created_by_user_id`, `funder_name`, `body_raw`, hashes, raw payload; a category whose source is `manual`, `ai`, `agent` |
| category block          | Only while the stored source is `rules` or null (`rulesMayOverwrite`); the feed's `unknown` withdraws a `rules` answer, never one with no source                                                                                                 | Operator and model labels                                                                                                              |
| `documents`             | Metadata, status, digest, text and PDF line spans                                                                                                                                                                                                | `id`, `storage_key` (its bucket), `source_key`, owner rows (uploads are never candidates), retry bookkeeping                           |
| `notice_documents`      | Links of feed notices to public documents                                                                                                                                                                                                        | Links to uploads and operator uploads; every link of a manual notice                                                                   |
| `projects`              | Every project fact, documents, team-lead links                                                                                                                                                                                                   | `team_lead_raw`                                                                                                                        |
| `team_leads`            | Name, title, bio, Bank page, photo                                                                                                                                                                                                               | E-mail, summary, links, unit, duty station (paid enrichment)                                                                           |
| `contract_awards`       | Award facts and bidders                                                                                                                                                                                                                          | `supplier_website*` (paid enrichment)                                                                                                  |
| `fx_rates`, `sanctions` | Whole rows                                                                                                                                                                                                                                       | —                                                                                                                                      |
| `sync_runs`             | The aggregator's runs (`trigger = ifi:<trigger>`, `details.origin = ifi`), so sync health and freshness keep reading real syncs                                                                                                                  | Pintell's own runs before the switch                                                                                                   |
| `source_logos`          | Nothing: compared only. The bytes are not served by the aggregator, so Pintell's weekly refresh stays                                                                                                                                            | Everything                                                                                                                             |

Notice bodies are sanitised again with Pintell's allow-list: the aggregator is an upstream.
Manual notices (`MAN-` ids) never appear in the feed; a manual notice that carries a bank's
id is updated by it, as a sync did, and stays `manual`.

## Documents

Documents keep **Pintell's ids**. A feed document is matched to a stored public row, in
this order: the aggregator id already recorded on it (`documents.ifi_id`, unique), the same
id (the aggregator imported Pintell's rows with their ids, DESIGN §8), the hash of its
normalised URL (`url_hash`), and — for a captured file without a URL — its SHA-256. A row
already mapped to another aggregator id is never taken by a weaker match. A notice that
names the same page under another id (the aggregator spells `https://www.cepo.cd` and
`https://www.cepo.cd/` as two documents) links to the row holding its URL, and the row
keeps its mapping; only a document's own change under such an id is reported. Only a document
Pintell has never seen gets a new row, under the aggregator's UUIDv7 (`source_key =
ifi:<id>` for a captured one). Every reference in a feed event goes through this mapping.

A notice lists its documents' metadata without text: a document it names that Pintell
lacks is inserted as a placeholder (`pending`, no digest), so the document's own change —
which carries text and spans — is applied in full. Text and spans are rewritten only when
the digest, the length or the presence of text moved.

## Document bytes

The source viewer and the PDF viewer read the bytes from Pintell's bucket
(`documents.storage_key`, presigned by `GET /v1/documents/:id/file`); extraction and
indexing read `document_texts` and `document_spans`, which the feed fills. Bytes are
copied by `mirror-document-bytes` through `documents.content(id)` (age-decrypted, the
service's signed digest checked when the last byte arrives) and stored content-addressed
exactly where the harvest stores them (`documents/<sha[0:2]>/<sha>.<ext>`), then recorded
only if the row still names those bytes. Bounded on purpose:

- **Lazy**: a read of a mirrored document without bytes queues a copy and answers `503`
  with `Retry-After: 10` (the API never waits on the aggregator).
- **Eager**: at most `MIRROR_EAGER_BYTES_LIMIT` (25) per pull, for newly readable documents
  an open focus opportunity links; these respect `DOCUMENT_STORAGE_MAX_GB`.
- Files over `HARVEST_MAX_BYTES` (60 MB) are not copied. New bytes of a changed document
  clear `storage_key`, so the next read copies the new version.

## Deletes

Product tables reference notices and documents with `ON DELETE CASCADE` (requirements,
extraction runs, evaluation criteria, expert positions, required documents, summaries,
declarations, compliance and match scores, analysis requests, tender rules) or
`SET NULL` (chat conversations; the source document of a verified quote, of a run). A feed
`delete` must never erase an organization's work silently, so (`delete-policy.ts`,
`references.ts`):

- **Notice**: absent → nothing; `provenance = manual` → kept untouched; referenced by any
  table above (or an award with a paid supplier-website lookup) → kept and marked
  `notices.upstream_deleted_at`; otherwise deleted (links, chunks, neighbours go with it).
  A marked notice is no longer an opportunity (`isOpportunityNotice`): it leaves open
  lists, recommendations, digests and reminders, while the work on it stays readable.
  An `upsert` later clears the mark.
- **Document**: found by mapping or id; quoted by a requirement, criterion, position,
  required document or run, or linked by a manual notice → kept; otherwise deleted.
  Bytes stay in the bucket (content-addressed; the prune removes orphans).
- **Team lead**: kept when Pintell paid to enrich it; otherwise deleted.
- Projects, awards, FX rates, sanctions, sync runs: deleted. A source logo: ignored.

**Closed before the deadline.** The feed never deletes a notice a bank ends early: its
lifecycle (live since 2026-11-29) sends an `upsert` with `status` `Closed` or `Cancelled`
when a complete walk of the bank's list finds the notice closed, cancelled, replaced by a
newer copy or gone. Pintell reads either status (any case) as the `closed` stage whatever
the deadline (`isClosedByIssuer`, `isOpenOpportunity` in `@pintell/db`; domain
`tenderStage`), so it leaves the same open lists, counts, recommendations, digests and
reminders; the notice stays an opportunity in the archive.

Every kept delete and every change that could not be applied (an award whose notice is not
stored, a state that fails the contract, an unknown entity) is recorded in
`mirror_discrepancies` and visible in the console.

## Shadow comparisons

Notices first: existence, kind, status, published date, deadline, title, country,
opportunity kind, and the set of public documents. Then documents (status, kind, digest,
length), projects (name, status, country, closing date, team leads, documents), awards
(date, price, supplier, bidders), team leads, FX rates, sanctions (by source and name key:
each side issues new ids on reload) and logos (digest). Sync runs are not compared.
`mirror_discrepancies` holds one row per entity, id and field, the latest observation
winning; an entity that agrees again drops its rows, so the table is the set of open
differences, not a log.

## Webhooks

`POST /v1/webhooks/ifi` (only while the mode is not `off`; 404 otherwise): public, under
the anonymous per-address rate limit, `application/jose` bodies of at most 64 KiB only.
The SDK's `webhooks.verify` checks the envelope (signed by the aggregator, sealed to
Pintell's encryption key, a webhook and not a replayed response, at most five minutes old);
anything else is `401`. The `eventId` is remembered in Redis for 24 hours (a redelivery is
acknowledged and dropped), one `mirror-pull` is queued with a 2 s delay (a burst becomes
one pull), the announced `latestSeq` is recorded for the console, and the answer is `204`.

## Operating

`GET /v1/console/mirror` (console: the card on **Ingestion → Sync runs**) shows the mode,
the applied and announced sequence numbers, the lag — an upper bound: everything the feed
held when the last pull read it to its end is applied — the last pull, a re-seed in
progress, and the open differences with samples. The job result of each pull (queue
`mirror`) carries the counts; the log line is `mirror pull finished`.

## Rollout

1. **Register the client** (aggregator operator):
   `bunx ifi-sdk keygen --out pintell.private.json` on a trusted machine; send only the
   printed public registration. The operator runs
   `ifi-admin client create pintell --scopes notices:read,projects:read,awards:read,documents:read,documents:content,reference:read,changes:read,webhooks:manage --sources all`
   with those public keys and returns the client id.
2. **Dokploy variables** (api and worker-core, `infra/dokploy/stack.env.example`):
   `IFI_BASE_URL=https://api-production-9014a.up.railway.app`, `IFI_CLIENT_ID`,
   `IFI_CLIENT_KEYS` = the whole JSON of `pintell.private.json` on one line (then delete the
   file). Keep `MIRROR_MODE=off`; deploy. Nothing changes.
3. **Shadow**: set `MIRROR_MODE=shadow`, deploy. The API now accepts webhooks; register
   the endpoint once (from a shell with the keys):
   `ifi.webhooks.create({ url: 'https://<API_HOST>/v1/webhooks/ifi' }, { idempotencyKey: 'pintell-v1' })`.
   Watch the console card: pulls `caught_up`, lag in minutes, differences.
4. **Observe a week.** Expected differences while both sides ingest: timing (one side
   read a change first) and documents only one side discovered. Investigate anything
   systematic (a field always differing, many `missing_locally`) before going on.
5. **Import and switch** (one deploy): set `INGEST_ENABLED=false`, `MIRROR_MODE=write`,
   and `MIRROR_SEED_SINCE` = the date the aggregator imported Pintell's export (blank
   re-reads every list: hours, at 600 requests a minute). The first pull re-seeds from the
   lists (the console shows the phase), maps every document, then follows the feed from the
   head it took first. Rollback at any point: `MIRROR_MODE=shadow` (or `off`) and
   `INGEST_ENABLED=true`; Pintell's own syncs resume from the rows the mirror left, which
   are the same rows.
6. **Remove the old ingest** once write mode has run green for a week: the
   `AGGREGATE_JOBS` handlers, `packages/sources`, and the harvest's discovery.

## Updating the SDK

`@ifi/sdk`, `@ifi/crypto` and `@ifi/contracts` are not published; they are vendored as
tarballs in `vendor/ifi/`, named with the aggregator commit they were built from, and the
root `overrides` pin every `@ifi/*` name to them (the `@ifi` scope on the public registry is
not ours). To update:

```bash
bun scripts/vendor-ifi-sdk.ts --from ../ifi-aggregator   # --ref <commit>, default HEAD
bun install
bunx turbo run build typecheck lint test --concurrency=2
git add vendor/ifi package.json packages/server-kit/package.json apps/api/package.json apps/worker/package.json bun.lock
```

The script clones the aggregator at the commit (never its working tree), installs from its
frozen lockfile, builds the three packages and packs them; identical input gives
byte-identical tarballs. The API and worker images copy `vendor/` into their install stages
(turbo prune copies only the tarballs a workspace names directly).

From 0.1.1 the three packages are built from the DevAid repository's `sdk/` workspace (the
TypeScript ifi-aggregator is retired): `bun sdk/scripts/pack.ts` there builds them from a
commit and names them `ifi-<package>-<version>-<sha>.tgz` the same way; copy them into
`vendor/ifi/`, replace the old file names in the root `overrides` and the three manifests
above, then `bun install` and the checks. That build adds the mirror-only funders `ungm`,
`isdb`, `afdb`, `ec`, `ted`, `iadb`, `grantsgov` (migration `0026_ifi_extended_sources`),
and the SDK no longer fails a page on a value it does not know: a list item or feed event
it cannot read is left out (`Page.skipped`, `ChangeBatch.skipped`, a single resource throws
`IfiUnknownValueError`), and the pull records each as an `invalid_state` difference.
