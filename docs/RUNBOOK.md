# Runbook

Incident playbooks for a Dokploy-hosted stack (docs/DEPLOYMENT.md). Each one: what you
see, how to confirm, what to do, and what not to do. Restores: infra/README.md, "Restore".

## Access

Run on the host (`ssh ops@<host>`, then `sudo -i`). `P` is the Dokploy app name of the
environment's compose service (Dokploy UI, or the list below).

```bash
docker ps --format '{{.Label "com.docker.compose.project"}}' | sort -u   # find P
P=<app-name>
svc() { docker ps -q --filter "label=com.docker.compose.project=$P" --filter "label=com.docker.compose.service=$1" | head -n1; }
logs() { docker logs --since "${2:-30m}" "$(svc "$1")" 2>&1 | tail -n 200; }
psql_() { docker exec -it "$(svc postgres)" psql -U postgres -d "${1:-pintell}"; }
redis_() { docker exec -it "$(svc redis)" redis-cli "$@"; }   # REDISCLI_AUTH is set in the container
# BullMQ admin with the worker's own code and REDIS_URL. Add `prefix` to the Queue options
# if packages/jobs uses a non-default one.
bullmq() { docker exec -i -w /app/apps/worker "$(svc worker-core)" node --input-type=module -; }
```

Queue counts and pause state (used by several playbooks):

```bash
bullmq <<'JS'
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
const connection = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
for (const name of ['ingest', 'harvest', 'extract', 'index', 'enrich', 'notify', 'maintenance']) {
  const queue = new Queue(name, { connection });
  const counts = await queue.getJobCounts('wait', 'active', 'delayed', 'prioritized', 'failed');
  console.log(name.padEnd(12), JSON.stringify(counts), (await queue.isPaused()) ? 'PAUSED' : '');
  await queue.close();
}
await connection.quit();
JS
```

## Deploy failed

**See**: the Deploy workflow is red; its log names the failed step.

- _promote-images_: "missing …" means the registry does not hold the commit's images: it
  was never published (CI red, or not on `main`). Fix CI; nothing was changed on the
  server. "registry error …" means the registry kept failing after five tries (a token,
  network or 5xx error, quoted in the message): the images may well exist, nothing moved
  and no rollback ran. Check https://www.githubstatus.com and re-run the failed Deploy run
  once ghcr.io answers (2026-12-02, run 46940346478, was such an outage).
- _dokploy-deploy_: open the deployment log in Dokploy. `db-snapshot` failing is usually a
  full disk (see below); `migrate` failing is a migration error: the old containers are
  still serving, fix forward with a new commit. "Every attempt timed out waiting for a
  lock" is not an error in the migration: a long transaction held a table it alters through
  every attempt, and nothing was applied. Find the holder, let it finish (or pause its
  queue), then run the deploy again:
  ```sql
  SELECT pid, now() - xact_start AS age, application_name, state, left(query, 100) AS query
  FROM pg_stat_activity WHERE xact_start IS NOT NULL ORDER BY xact_start LIMIT 10;
  ```
- _verify-release_: the last observation says which component did not report the SHA.
  The workflow has already put the previous release back unless it could not read one.

**Do not** re-run a failed production deploy without reading why it failed; a migration
that ran is not undone by the rollback.

## Closing the site to visitors

`SITE_CLOSED=true` (web) shows a visitor without a session only the welcome page with its
contact form, in every language; every other page redirects there. Signed-in visitors see the
site unchanged. Sign-in stays reachable by its address (`/<locale>/sign-in`) but nothing links
to it; registration (`/<locale>/sign-up`, where Clerk invitation links land) is closed with the
rest. The privacy notice stays open because the consent banner and the footer link to it.

- **Close or reopen:** set `SITE_CLOSED` in the Dokploy environment to `true` or `false` and
  redeploy the stack. The web container reads it at request time, so no image is built.
- **The form** posts to `POST /v1/contact-requests` (public, five messages per ten minutes per
  address, a hidden trap field for bots). The API queues a `notify` / `contact-request` job;
  worker-core sends it as plain text to `CONTACT_TELEGRAM_BOT_TOKEN` /
  `CONTACT_TELEGRAM_CHAT_ID` (unset: the operator pair `TELEGRAM_BOT_TOKEN` /
  `TELEGRAM_CHANNEL_ID`). A person's chat id works only after they have started the bot.
- **A message did not arrive:** the job retries for about two hours, then stays among the
  failed `notify` jobs for two weeks; the message is the job's data in Redis and is stored
  nowhere else. "No Telegram bot is configured" means the variables are missing on worker-core;
  "chat not found" or "bot was blocked" means the recipient has to start the bot.
- The API's own public routes (`/v1/tenders`, …) are not closed by this flag.

## A container runs a stale release

**See**: verify-release reports `workers on another release` or a replica with an old SHA.

```bash
for s in api worker-core worker-ai web console; do
  for id in $(docker ps -q --filter "label=com.docker.compose.project=$P" --filter "label=com.docker.compose.service=$s"); do
    echo "$s $(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$id" | grep ^RELEASE=) $(docker inspect -f '{{.Image}}' "$id" | cut -c1-19)"
  done
done
```

A mismatch means that container was not recreated (Dokploy deploy interrupted, or a
container started by hand). Redeploy from Dokploy; `pull_policy: always` pulls the tag
again. Never `docker restart` your way out: a restart keeps the old image.

## Queue backlog

**See**: `wait` or `prioritized` growing for one queue across several counts; console
queue page stale; notices not getting summaries or indexes.

1. Is the consumer alive? `logs worker-ai` (extract/index) or `logs worker-core`; check
   `docker ps` health. A crash loop shows as restarts, an unhealthy worker as `(unhealthy)`.
2. Is it paused? The counts snippet prints `PAUSED`; resume with `queue.resume()` in the
   same snippet style once the cause is gone.
3. Is it slow for an outside reason (rate limit, model outage)? See the next sections
   before adding capacity: more workers against a 429 only produce more 429s.
4. Is PostgreSQL down or restarting? A job that fails while the database does not answer
   keeps its slot until it answers again, so the queue holds its jobs instead of failing
   them one after another. The worker logs `database unreachable` once per slot and
   `job slot released` when the database is back (up to 30 s after it is); the backlog
   then clears by itself. Fix the database, not the queue.
5. Capacity: set `WORKER_AI_REPLICAS` (or `WORKER_CORE_REPLICAS`) in Dokploy and redeploy.
   Each replica adds `DATABASE_POOL_MAX` connections; stay within the budget.

**Do not** delete `bull:*` keys by hand; BullMQ's lists, sets and locks must stay
consistent. Use `queue.drain()` only for jobs that are safe to lose (it drops waiting jobs).

## Failed jobs

**See**: `failed` rising; Sentry issues from the worker project.

```bash
bullmq <<'JS'
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
const connection = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
const queue = new Queue('extract', { connection });            // queue to inspect
for (const job of await queue.getFailed(0, 19)) {
  console.log(job.id, job.name, job.attemptsMade, '|', job.failedReason?.slice(0, 160));
}
// After the cause is fixed, retry them (or job.remove() the ones that must not run again):
// for (const job of await queue.getFailed(0, 999)) await job.retry();
await queue.close(); await connection.quit();
JS
```

Group by `failedReason`. A single reason across many jobs is one bug or one upstream;
fix it, deploy, then retry. Jobs are idempotent by contract, so a retry after a partial
run is safe.

## Upstream source down or blocking us (e.g. EBRD)

**See**: `sync-ebrd` (or another source) failing repeatedly with 403/429, connection resets
or timeouts; `sync_runs` rows with errors; legacy experience: EBRD blocks by IP.

1. Confirm it is us and not them: compare from the host and from elsewhere.
   ```bash
   docker exec "$(svc worker-core)" node -e "fetch('https://ecepp.ebrd.com/',{signal:AbortSignal.timeout(15000)}).then(r=>console.log(r.status),e=>console.log(e.cause?.code??e.message))"
   curl -sS -o /dev/null -w '%{http_code}\n' https://ecepp.ebrd.com/                       # from your laptop
   ```
   Host blocked but laptop fine = an IP block. Both failing = their outage: do nothing,
   the scheduled sync retries with backoff and the mirror keeps serving what it has.
2. Stop hammering while blocked: every retry extends the block. Remove the source's job
   scheduler (`queue.removeJobScheduler('<scheduler id from packages/jobs>')` on `ingest`)
   and set the source's disable flag if packages/jobs provides one, because schedulers are
   re-registered at worker boot.
3. Ask the source for allow-listing with the host's egress IP (`curl -s ifconfig.me` on the
   host), our User-Agent and our request rate. Keep per-source delays conservative.
4. When unblocked, re-enable, redeploy, and watch the first run.

## Model API outage or refusals

**See**: `extract`/`index` jobs failing with 429/500/529 (Anthropic overloaded) or
Gemini `RESOURCE_EXHAUSTED`; chat returning its model-unavailable error code.

1. Check status.anthropic.com and the Google AI Studio status page; check the provider
   console for spend limits (a hit limit looks exactly like an outage).
2. Short outage: nothing to do; retries with exponential backoff absorb it.
3. Long outage: pause `extract` and `index` so attempts are not burnt and failures do not
   pile up (`await new Queue('extract', { connection }).pause()`); resume afterwards. Chat
   degrades on its own and says so.
4. **Refusals** (`stop_reason: "refusal"`) are about specific input, not an outage: they
   are not retried. Review the notice in the console; do not loop it through retries.

## Database disk full

**See**: `db-snapshot` failing (deploys blocked, by design), `could not extend file`,
`No space left on device` in `logs postgres`, writes failing across the API.

```bash
df -h / /var/lib/docker
docker system df
du -sh /var/lib/docker/volumes/* 2>/dev/null | sort -h | tail
du -sh /var/backups/pintell/*
```

Reclaim in this order: unused images (`docker image prune -a --filter until=168h`), build
cache (`docker builder prune -f`), local backup sets beyond `KEEP_LOCAL`, then older
pre-deploy snapshots (lower `SNAPSHOT_KEEP`). Then find what grew:

```sql
SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS size
FROM pg_statio_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 15;
```

The lasting fix is a bigger volume (resize at the provider, then `resize2fs`/`xfs_growfs`).
**Never delete files under the Postgres data directory or `pg_wal` by hand**; that is how
a full disk becomes a lost database.

## Redis memory

**See**: `OOM command not allowed when used memory > 'maxmemory'` in API or worker logs.
With `noeviction` this is the intended failure: writes stop, no job is silently dropped.

```bash
redis_ INFO memory | grep -E 'used_memory_human|maxmemory_human|mem_fragmentation_ratio'
redis_ --bigkeys
```

Usual causes: completed/failed jobs never trimmed (every queue needs `removeOnComplete` and
`removeOnFail` limits in packages/jobs; failed jobs are kept 14 days and at most 2,000 per
queue), a large backlog, or cache keys without TTL. Relief:
`await queue.clean(0, 10000, 'completed')` per queue, then fix the cause. Raise
`REDIS_MAXMEMORY` only within `REDIS_MEM_LIMIT` minus fork headroom (about a third).
**Never** switch `maxmemory-policy` to an `allkeys-*`/`volatile-*` policy: eviction deletes
queued jobs without a trace.

## Slow queries

`log_min_duration_statement=500ms` writes slow statements to `logs postgres`. The heavy
hitters overall:

```sql
SELECT calls, round(mean_exec_time) AS mean_ms, round(total_exec_time) AS total_ms,
       left(query, 120) AS query
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 15;
```

## IFI Aggregator mirror

Design and rollout: [MIRROR.md](MIRROR.md). The console card on **Ingestion → Sync runs**
(`GET /v1/console/mirror`) shows the mode, the applied sequence, the lag (an upper bound),
the last pull and the open differences.

**Switching modes.** `off` → `shadow` → `write` is one Dokploy change each (api and
worker-core read the same variables):

- **Shadow**: `MIRROR_MODE=shadow` with `IFI_BASE_URL`, `IFI_CLIENT_ID`, `IFI_CLIENT_KEYS`
  set. Pintell's own ingest keeps running; nothing aggregate is written by the mirror.
- **Write**: `MIRROR_MODE=write` **and** `INGEST_ENABLED=false` in the same deploy (the
  worker refuses to boot with write mode while ingest is on: `INGEST_ENABLED: must be
false while MIRROR_MODE=write`). Optionally `MIRROR_SEED_SINCE=<date the aggregator
imported Pintell's export>` to bound the first re-seed.
- **Back**: `MIRROR_MODE=shadow` (or `off`) and `INGEST_ENABLED=true`. The bank syncs
  resume on the rows the mirror wrote; nothing needs undoing.

**Pulls failing.** The last run's error on the card says which:

- `integrity check failed (…)`: the keys in `IFI_CLIENT_KEYS` are not the ones the
  aggregator has registered, or the host clock is off by minutes (responses are fresh for
  five minutes). Check `timedatectl` on the host; compare the key ids with the operator.
- `aggregator answered 401 invalid_client` / `403`: the client is suspended, a key was
  revoked or a scope is missing (`ifi-admin client show pintell`).
- `aggregator unreachable after 4 attempts`: the aggregator (Railway) is down. Nothing to
  do: the schedule retries every two minutes from the stored cursor, and the tables keep
  serving what they have.

**Lag growing while pulls succeed.** Each pull stops after `MIRROR_RUN_BUDGET_SECONDS`
and queues its continuation; a backlog (a re-seed, a burst of document texts) drains at
that rate. `mirror` jobs failing in the queue list point at the cause above.

**Cursor expired (410).** Shows as `feed / cursor / gap` (shadow) or a re-seed in
progress (write); both recover on their own. A seed that keeps restarting its list means
pulls are more than 24 hours apart: fix the worker first.

**Forcing a re-seed.** Queue `mirror-pull` with `{ "trigger": "operator", "reseed": true,
"since": "<ISO instant>" }` on the `mirror` queue (the BullMQ admin snippet under
"Access"). In write mode it re-reads the lists from `since`; in shadow mode it restarts at
the head.

**Webhooks not arriving.** The fallback schedule keeps the mirror within two minutes
anyway. Check the subscription (`ifi.webhooks.list()`): one paused after 24 hours of
failed deliveries is resumed by registering it again. `401` answers in the API log mean the
deliveries are not sealed for Pintell's current key.

**A document shows "try again".** In write mode the first read of a mirrored document
without bytes queues `mirror-document-bytes` and answers `503`; the copy takes seconds.
Repeated failures of that job name the reason (`too_large`, an integrity error).

## Pipeline operations from the console

The legacy management commands are console actions now. Each asks for confirmation,
is audited with the job ids it queued, and answers with a job whose state the screen
follows (`GET /v1/console/jobs/<queue>/<id>`; finished jobs are kept a day).

| Legacy command                                                               | Console                                               | Module      |
| ---------------------------------------------------------------------------- | ----------------------------------------------------- | ----------- |
| `sync_tenders --pages/--rows/--country/--method`                             | Sync runs → Manual runs → Sync a source               | `ingestion` |
| `sync_adb` / `sync_ebrd --refresh-profiles`                                  | same form, "Re-read every open profile page"          | `ingestion` |
| `backfill_tenders --partition/--pages/--rows`                                | Archive backfill → Run the next slice, or Manual runs | `ingestion` |
| `harvest_documents --discover/--fetch/--status`                              | Pipeline operations → Document harvest                | `ingestion` |
| `enrich_tenders --classify/--classify-archive/--reclassify/--no-ai/--status` | Pipeline operations → Tender directions               | `ingestion` |
| `prune_out_of_scope [--apply] [--keep-blobs]`                                | Pipeline operations → Prune out-of-scope notices      | `ingestion` |
| `archive_to_qdrant --kind/--focus/--limit/--dry-run/--status`                | Search index → Re-index                               | `index`     |
| `compute_similar_awards --all/--recompute/--everywhere`                      | Search index → Similar awards                         | `index`     |

- **Prune** is a dry run first; only that finished dry run can be applied (the API checks
  the job id). It is refused while `INGEST_FOCUS_ONLY` is off or the group is unknown.
  Afterwards run `VACUUM ANALYZE` (`psql_`) to return the space. There is no undo.
- **Re-index**: count with a dry run before a real run; a real run needs
  `INDEXING_ENABLED` (without a Gemini key it indexes for keyword search only, with no
  vectors). "Keep going" chains bounded batches; to stop a
  chain, remove the waiting `reindex-scope` job from the `index` queue.
- **Reclassify** is rules only and never touches `manual`, `ai` or `agent` labels; the model
  is only ever asked about open notices of the focus group.
- **Opportunity backfill**: after a release that changes how a bank's records map (kind,
  submission details, terms, description), run
  `node --env-file=.env apps/worker/dist/scripts/backfill-opportunity.js`. It fetches
  nothing: every notice of a source whose adapter declares a re-mapper
  (`STORED_NOTICE_REMAPPERS`: World Bank and ADB) is mapped again from its stored raw
  payload, then notices without sectors take their project's. It reports changed rows and
  cleared correspondence roles per source, and is idempotent (a second run changes nothing).
  A project's sector keys are re-mapped by its own next sync.
- **Re-reading stored documents** after an extractor learns a format (DOC and XLS did):
  `node --env-file=.env apps/worker/dist/scripts/reextract-stored-documents.js` reads every
  stored `no_text` document of an unknown or legacy Office format again from its stored bytes,
  on the worker's isolated threads, and replaces its row and text. Nothing is fetched.
- **World Bank pipeline** (potential opportunities) syncs daily at 04:43 UTC; to refresh it
  now, queue `sync-worldbank-pipeline` with `{ "trigger": "operator" }`. An empty answer
  removes nothing; a truncated one fails the run.
- **World Bank project documents**: the harvest mirrors each project's ESRS (the contact
  tiers read it) and nothing else of the project library by default. With
  `HARVEST_PROJECT_DOCUMENTS=true` it also mirrors the readable types (procurement plans
  first, then PAD, PID, project paper, ESCP) of focus-region projects with an open notice or
  one from the last 90 days. Tender documents are not affected either way.
- **Document storage guard**: while stored documents take `DOCUMENT_STORAGE_MAX_GB` or more
  (default 20; set it on the worker and the API alike), the harvest still discovers links but
  fetches nothing new, and logs "document storage is past DOCUMENT_STORAGE_MAX_GB". The
  console's system page shows `harvest.storedGb` and `harvest.storageFull`. Each stored file
  counts once, however many rows share it. Relief: raise the limit if the disk has room, or
  purge what is not needed (below). The guard reads what we stored, not the free space.
- **Purging mirrored project documents** (from before the switch above):
  `node --env-file=.env apps/worker/dist/scripts/purge-project-documents.js` prints what
  would go (rows and bytes by status, files shared with other documents, references that
  would lose their document). ToR, RFP, EOI, templates and ESRS are kept even when a
  file was classified as `project_doc`; the dry run reports that protected count.
  `--apply [--batch N]` (default 100) deletes each batch's
  stored files, then its rows. Texts, spans, chunks and notice links cascade; extraction
  rows keep their quote and lose only the document id; `project_documents` is untouched; a
  project document some notice links is kept. A stop at any point leaves nothing
  half-done: run it again to resume. It ends with `VACUUM (ANALYZE)` on the document
  tables. On Docker Desktop the freed space stays inside the WSL disk image until that
  image is compacted.
- **RFP sections in ToR compliance**: `RFP_IN_TOR_COMPLIANCE=false` on both the worker and
  the API stops RFP sections being read (L3) and shown as ToR; rows already extracted from
  them are hidden, not deleted, so switching it back shows them again.
- **ADB opportunity backfill**: after a release that changes what a CSRN read collects
  (migration 0007 added every tab, captured files, sectors and projects), run `sync_adb`
  with "Re-read every open profile page" once; routine runs only re-read notices whose
  row moved or whose read is older than 7 days. A full re-read is slow by design — the
  CMS answers one request at a time; one listing page (25 notices, 93 files, both filter
  walks) took 39 minutes — so expect hours for ~190 notices. A file the CMS does not
  finish serving within 10 minutes counts in the run's `filesFailed`, makes the run
  `partial`, and is tried again at that notice's next read. To try one page against a local
  database without queueing follow-ups:
  `node --env-file=.env apps/worker/dist/scripts/sync-adb-sample.js 1` (after
  `bun run --cwd apps/worker build`; Node, not Bun, because the CMS session needs undici's
  cookie parser).
- **Bank logos** refresh on Mondays at 03:13 UTC; `POST /v1/console/actions/source-logos`
  refreshes them now. `select source, located, last_error, checked_at from source_logos`
  shows each bank: `located = fallback` with a `last_error` means its page no longer names
  the logo, so update that bank's `identity.ts`; a failed refresh keeps the last good logo.
- **First boot**: with `INITIAL_SYNC_ENABLED` on and an empty `notices` table, the first
  `ingest` worker queues one sync per enabled source (trigger `startup`), once per hour at
  most across replicas.
- Cadences, batch sizes, page caps and harvest limits are env tunables (`.env.example`,
  "Worker tunables"); a changed interval takes effect when the worker restarts.

## A public scan that is not read

**See**: a tender's document page shows a file as queued for a long time, or a tender whose
only Terms of Reference is a scan has no requirements from it.

A public PDF without a text layer is transcribed only when an open notice of the reading scope
links it (a tender an organization asked to have analysed, in any country; with
`EXTRACTION_ENABLED`, every notice of the focus group too), and only when that notice's reading
would take it (at most three documents a notice; a drawing set behind readable Terms of
Reference is left alone). The `extract-pending` sweep queues it (its result counts them,
`scans`), and so does every paid pass of the notice, which is the only way in while
`EXTRACTION_ENABLED` is off. What became of each one is on the document row:

```sql
-- Public scans of open notices and where their transcription stands.
SELECT d.id, d.page_count, d.status, d.last_error, d.last_attempt_at, d.next_attempt_at,
       (d.storage_key IS NOT NULL) AS stored, t.source, t.transcription->>'costUsd' AS cost_usd
FROM documents d
JOIN notice_documents nd ON nd.document_id = d.id
JOIN notices n ON n.id = nd.notice_id AND n.deadline_at >= now()
LEFT JOIN document_texts t ON t.document_id = d.id
WHERE d.owner_organization_id IS NULL AND d.format = 'pdf' AND d.has_text_layer = false
ORDER BY d.last_attempt_at DESC NULLS LAST;
```

- `transcription_queued: …`: queued or being read; a mark six hours old is queued again.
- `<reason>: transcription: <detail>` with `next_attempt_at` set: it cost nothing
  (`out_of_scope`, `spend_cap`, the provider did not answer) and the sweep tries again then.
- The same without `next_attempt_at`: billed and gave no page, or a file that cannot be split;
  not retried on its own. To try once more, set `last_error = 'no usable text layer'` on the row.
- `fetched` with `source = 'transcribed'`: read; `transcription_gaps: …` names missing pages.

Its spend shows on the console's AI usage page as "Scan transcription (tender documents)" and
counts toward the public ceilings with extraction.

## Token allowance held by orphaned reservations

**See**: an organization is refused with `quota_exhausted` while its settled usage is well
below its limit; `GET /v1/organization/usage` shows `reserved` staying above zero.

Every hold is a row in `token_reservations` until its request settles or releases it, and
`token_usage.reserved_tokens` is their sum. The `reclaim-token-reservations` job
(`maintenance` queue, 41 minutes past each hour) deletes holds older than two hours and
takes exactly their tokens off the total, however busy the organization is otherwise; each
reclaim is logged as `orphaned token reservations reclaimed` (a process died mid-request).
The same job deletes stale rows of `public_spend_holds`: the worst-case dollar cost each
public extraction, summary, similarity call or public scan transcription holds against the
daily and monthly ceilings until its run settles (a transcription's calls are booked in
`ai_calls` as `public_transcription`). A hold older than two hours already stops counting toward the
ceilings, so a crashed worker can delay public extraction by at most that long.

```sql
-- Holds per organization and period, oldest first; compare with the running total.
SELECT r.organization_id, r.period, count(*) AS holds, sum(r.tokens) AS held,
       min(r.created_at) AS oldest, u.reserved_tokens
FROM token_reservations r
JOIN token_usage u USING (organization_id, period)
GROUP BY r.organization_id, r.period, u.reserved_tokens
ORDER BY oldest;
```

1. Holds younger than two hours are live requests: wait for them, or for the sweep.
2. Holds older than that mean the sweep is not running: check the `maintenance` queue
   (`bullmq` above) and `logs worker-core`.
3. A total above its holds with no holds at all can only date from before migration
   `0006_token_reservations` (those holds were never itemised). Once no worker or API of
   the older release is running, realign the rows that have been quiet for two hours:

   ```sql
   UPDATE token_usage u
   SET reserved_tokens = coalesce((SELECT sum(r.tokens) FROM token_reservations r
                                   WHERE r.organization_id = u.organization_id
                                     AND r.period = u.period), 0)
   WHERE u.updated_at < now() - interval '2 hours'
     AND u.reserved_tokens > coalesce((SELECT sum(r.tokens) FROM token_reservations r
                                       WHERE r.organization_id = u.organization_id
                                         AND r.period = u.period), 0);
   ```

**Never** zero `reserved_tokens` or delete holds of an active organization by hand: the
limit check would let its running requests overshoot together.

## Extraction quality reports

Read-only reports for judging the pipeline; none writes, and none calls a paid model.
Locally they read `.env` (`bun run …` at the repository root); on the host run the built
file in the worker container:

```bash
docker exec -it "$(svc worker-core)" node dist/scripts/report-grounding.js --from 2026-01
docker exec -it "$(svc worker-core)" node ../../packages/search/dist/scripts/eval-representative.js --sample 40 --show
```

- **`bun run report:grounding [--from YYYY-MM] [--to YYYY-MM] [--json]`** — every stored
  requirement, expert position, evaluation criterion and required document (legacy
  `extract_requirements --status`), by layer, notice source, month, row kind and evidence
  origin (notice body, mirrored document, private upload), plus runs by status.
  _grounded_ and _not found_ are shares of the checked rows (not found is the
  hallucination signal and is never shown to a vendor); _unchecked_ is the share of all
  rows never checked, kept out of the rate so a layer that verifies nothing cannot raise
  it. A dash means nothing was checked, not zero. Months are UTC and both ends inclusive.
- **`bun run eval:representative [--sample N] [--show] [--json]`** — how distinctive the
  passage each similar-awards panel matches on is (legacy `eval_representative`). For the
  first N indexed notices in source-key order (default 30), it counts how many other
  notices hold a near-duplicate of the chosen passage and of the notice's first passage
  (the centroid it replaced). Lower is better; the _boilerplate rate_ (still at the scan
  ceiling) is the headline, and _less distinctive_ counts notices where a passage naming
  the title's trade outranked a rarer one. Each notice costs about a dozen vector
  searches, so keep the sample modest on a busy database.
- **`bun run --cwd apps/worker eval:grounding [min-rate]`** — the gold-set evaluation; its
  L2/L3 layers bill the configured Anthropic key.

## Object storage: backups, restores, lifecycle

**See**: the `OBJECT_BACKUP_HEARTBEAT_URL` check alerting, or
`systemctl status pintell-backup-objects@production` failed; an expert photo or a vendor
upload answering 404; objects under `experts/photos/new/` older than a day.

- **Backup failed**: `journalctl -u pintell-backup-objects@production -e`. The script dies on
  the first failed rclone step and names it. `AccessDenied` on `src:` is the documents
  token (Object Read on the documents bucket); on `r2:`/`secure:` the backups token. Fix and
  `systemctl start pintell-backup-objects@production`: a partial set is removed on the next
  run, and objects already in the previous set are copied server-side, not uploaded again.
- **An object is missing**: find the newest complete set holding it, then restore just that
  prefix (infra/README.md, "Restore"). A dry run first shows exactly what would be copied;
  `--ignore-existing` means nothing live is ever overwritten.
  ```bash
  bash /usr/local/lib/pintell/backup/restore-objects.sh production latest uploads
  ```
  A restored photo keeps its `Content-Type`. If the console refuses one as "not a JPEG, PNG
  or WebP image", look at what is stored:
  ```bash
  set -a; . /etc/pintell/backup-production.env; set +a; . /usr/local/lib/pintell/backup/lib.sh
  LOCAL_DIR=/var/backups/pintell/production
  init_source "$DOCUMENTS_ACCESS_KEY_ID" "$DOCUMENTS_SECRET_ACCESS_KEY"
  rclone lsjson -M "$SOURCE/experts/photos/<expert id>/<photo id>"
  ```
- **Staged photos pile up / lifecycle drift**: check the bucket against the code, then apply
  (an R2 token with Admin Read & Write; docs/DEPLOYMENT.md, "R2"):
  ```bash
  S3_ENDPOINT=… S3_BUCKET=… S3_ACCESS_KEY_ID=… S3_SECRET_ACCESS_KEY=… \
    bash infra/scripts/storage-lifecycle.sh ghcr.io/<owner>/pintell-api:<running sha> --check
  ```
  Exit 1 prints the difference (`add …; update …; remove …`); run again without `--check`.
  R2 applies lifecycle rules asynchronously, usually within a day of an object qualifying.

**Do not** add lifecycle rules in the Cloudflare dashboard: the next apply removes them.
Change `LIFECYCLE_RULES` instead. Never add an expiry rule for `uploads/` or `documents/`:
both are permanent homes of their objects, not staging areas.
