# Deployment

How Pintell gets from a merged pull request to a verified production release, and how the
host, Cloudflare, Clerk and the observability stack are set up. Incident playbooks:
[RUNBOOK.md](RUNBOOK.md). Infrastructure files and Dokploy clicks: [infra/README.md](../infra/README.md).

## The pipeline

```
pull request ──► CI: verify · database (migrations, integration) · images it changes (built, booted, not pushed)
merge to main ─► CI again ─► images pushed to GHCR: api/worker :<sha>, web/console :<sha>-<env>
                             (an image the change cannot alter is re-tagged from the last green commit;
                             a newer merge cancels the run in flight, and its own run covers both)
             └─► Deploy (workflow_run, green only) ─► staging
manual Deploy (environment: production, reviewer approval) ─► production

Deploy job:  bucket lifecycle (if configured) ─► record running release (deploy/<env>)
             ─► promote-images.sh (retag <sha> → :<env>) ─► image-releases.sh
             ─► Dokploy compose deploy: pull ─► db-snapshot ─► migrate ─► replace containers
             ─► verify-release.sh through Cloudflare + Traefik ─► on failure: re-promote the
                previous SHA, redeploy, verify it (the database is never rolled back)
```

Why it is built this way, from the legacy incidents (legacy D62/D63):

- **Images carry their commit** (`RELEASE`, OCI label `org.opencontainers.image.revision`),
  and a deploy passes only when the API replicas, every worker and both front ends report
  the commit their shipped image was built from. A worker once ran a stale image for
  weeks; now that fails the deploy within minutes.
- **Only what changed is rebuilt and restarted.** `affected-apps.mjs` maps the diff since
  the last green commit onto each app and the workspaces it reaches; an unaffected image is
  re-tagged (`reuse-image.sh`), keeps its digest, and Docker leaves its container running,
  so a web-only change no longer interrupts a worker mid-sync. A re-tag is refused when a
  front end's public build arguments changed. Repository variable `REUSE_IMAGES=false`
  rebuilds everything. A change to `docs/` or Markdown alone runs no CI and deploys nothing.
- **A merge is not checked twice.** A pull request run keeps the tree it checked (GitHub's
  merge of its head into its base) as the `tested-tree` artifact. When main's merge commit
  has exactly that tree and that run's `verify` and `database` jobs succeeded, main skips
  both (`tested-in-pr.sh`): same files, same lockfile, same workflow. Main moving in between,
  a squash or rebase merge, or a failed lookup runs every check as before; repository
  variable `REUSE_PR_CHECKS=false` always does. Images are still built on main: a pull
  request never publishes, builds its front ends for staging, and its image would carry
  the merge ref's commit instead of main's.
- **Every new image starts once before it is published** (`boot-image.sh`): the front ends
  must pass their HEALTHCHECK, the API and the worker must load their whole module graph.
- **No dump, no deploy.** `db-snapshot` must succeed before `migrate` runs; `migrate` must
  succeed before any API or worker container is replaced.
- **Health is checked through the proxy**, not inside the container, so a Traefik or
  Cloudflare misconfiguration is a failed deploy rather than a silent outage.
- **Only green commits have images.** CI pushes after every job passed; `promote-images.sh`
  refuses a SHA without images. This is the gate, not a workflow `if:`.
- **Only main's commits, deployed by main's tooling.** Deploy refuses a SHA that `main` does
  not contain, and runs `infra/scripts` from its own commit (main), not from the commit it
  deploys; the Dokploy credentials reach only the steps that call Dokploy. An environment's
  deployment-branch rule pins the workflow's ref, not the SHA typed into a dispatch, so
  without the check a write-access user could hand a fork's commit to the deploy secrets.

## Health contract (application engineers)

| Endpoint                | Served by         | Must return                                                                                                  |
| ----------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /v1/health/live`   | api, `PORT=4000`  | 200 `{"status":"ok","release":"<RELEASE>"}`; no dependency checks; `Cache-Control: no-store`                 |
| `GET /v1/health/ready`  | api               | 200 when PostgreSQL, Redis and Permify answer, else 503; body `{"status","checks":{…},"workers":[…]}`        |
| `GET /api/health`       | web, console      | 200 `{"status":"ok","release":"<RELEASE>"}`; `dynamic = 'force-dynamic'`; excluded from auth/i18n middleware |
| `GET :9464/health/live` | worker (internal) | 200 while its BullMQ workers run and Redis is connected, else 503 (`WORKER_HEALTH_PORT`)                     |

`workers` in `/v1/health/ready` comes from heartbeats: every worker process writes
`{release, queues[]}` to a Redis key with a 30 s TTL (refreshed every 10 s) and the API lists
the live ones' releases, with `queuesWithoutWorker`, the number of queues none of them
consumes (the names stay off the public endpoint; the console's System screen lists them).
It is how the deploy verifies the workers, which have no public port.
Processes must exit non-zero on unrecoverable errors: Docker restarts crashed containers,
but plain Compose does not restart an _unhealthy_ one.

## Host (Ubuntu 24.04 LTS or Debian 12)

Sized like the legacy host: 4 vCPU, 8 GB RAM, SSD. Production gets its own host; staging
runs on a second, smaller one (Dokploy → Servers) with the sizing overrides at the end of
`infra/dokploy/stack.env.example`.

```bash
adduser ops && usermod -aG sudo ops                       # then install your SSH key for ops
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' \
  > /etc/ssh/sshd_config.d/10-hardening.conf && systemctl reload ssh
apt-get update && apt-get install -y unattended-upgrades fail2ban && dpkg-reconfigure -plow unattended-upgrades
timedatectl set-timezone UTC
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
printf 'vm.swappiness = 10\nvm.overcommit_memory = 1\n' > /etc/sysctl.d/99-pintell.conf && sysctl --system
install -D -m 0644 infra/docker/daemon.json /etc/docker/daemon.json   # before Docker starts
```

- **Swap** exists so a spike is slow instead of fatal; `swappiness=10` keeps it unused otherwise.
- **`vm.overcommit_memory = 1`** lets Redis fork for AOF rewrites without failing under load.
- **Log caps** (`daemon.json`, 50 MB × 5) apply to every container, Dokploy's own included,
  and only to containers created after the file exists: write it before installing Dokploy.
- **Firewall at the provider**, not with ufw: Docker's published ports bypass ufw. Allow 22
  from admin addresses, 80/443 from [Cloudflare's ranges](https://www.cloudflare.com/ips/)
  only. Keep 3000 (Dokploy UI) and 8080 (Traefik API, `insecure: true` by default) closed:
  give the Dokploy UI a domain and reach it through Cloudflare Access or a VPN.

Install Dokploy with the command from its documentation, then: create the admin with 2FA,
set the Let's Encrypt e-mail (Traefik's default is a placeholder), and follow
**Dokploy setup** in `infra/README.md` for the registry, environments and compose services.

## Resource budget (production host, 4 vCPU / 8 GB)

| Service       | mem_limit   | cpus    | Heap / notes                                       |
| ------------- | ----------- | ------- | -------------------------------------------------- |
| postgres      | 2048m       | 2.0     | shared_buffers 512MB, effective_cache_size 1536MB  |
| redis         | 512m        | 1.0     | maxmemory 320mb; the rest is fork headroom         |
| api × 2       | 512m each   | 1.0     | `--max-old-space-size=384`                         |
| worker-core   | 1280m       | 1.5     | 640 MB heap, 256 MB tmpfs, ADB Chromium fallback   |
| worker-ai     | 640m        | 1.0     | 448 MB heap                                        |
| web / console | 512m / 320m | 1.0/0.5 | 384 / 256 MB heap                                  |
| permify       | 256m        | 0.5     |                                                    |
| **Total**     | **6.6 GB**  |         | + Dokploy/Traefik ≈ 0.8 GB, OS ≈ 0.5 GB, 4 GB swap |

`db-snapshot` and `migrate` (512m each) run and exit before the API and workers start. CPU
limits are caps, not reservations: they stop one PDF-parsing spike from starving PostgreSQL.

**Connection budget** (`max_connections=80`): api 2 × 10 + worker-core 10 + worker-ai 6 +
permify 10 + migrate/snapshot 4 + operators and superuser reserve 10 = 60, leaving room for
a third API replica. Adding replicas means raising `PG_MAX_CONNECTIONS` (and checking
`work_mem × connections` against `PG_MEM_LIMIT`).

## Cloudflare

- **DNS**: proxied `A` records for `WEB_HOST`, `CONSOLE_HOST`, `API_HOST`. SSL/TLS mode
  **Full (strict)**, Always Use HTTPS, minimum TLS 1.2; enable HSTS once stable.
- **Certificates**: Traefik's default resolver is Let's Encrypt HTTP-01 on port 80. Behind
  the proxy, renewals need `/.well-known/acme-challenge/*` to reach port 80 unredirected
  (a Configuration Rule disabling Always Use HTTPS for that path). More robust: add a
  DNS-01 resolver named `cloudflare` to Dokploy's Traefik (Cloudflare API token with
  `Zone:DNS:Edit`) and set `TLS_CERT_RESOLVER=cloudflare`.
- **Client IPs**: set Traefik's `forwardedHeaders.trustedIPs` on `websecure` to
  Cloudflare's ranges; the API must trust exactly one proxy hop for rate limiting.
- **Cache**: `/_next/static/*` cache everything (immutable). Public tender pages are cached
  per their `s-maxage` via a Cache Rule on `WEB_HOST` that bypasses when the Clerk
  `__session` cookie is present. Never cache `API_HOST`.
- **WAF**: a custom rule that skips Bot Fight Mode / managed challenges for
  `/v1/health/*`, `/api/health` and `/v1/webhooks/*`; otherwise the deploy verification
  from GitHub runners and Clerk's webhook deliveries get challenged and fail.
- **SSE**: chat streams through the proxy; the API sends a heartbeat at least every 60 s
  (Cloudflare closes idle connections after 100 s).

### R2

- Buckets `pintell-documents-staging`, `pintell-documents-production` (private) and
  `pintell-backups` (private, separate token). One API token per bucket, Object Read & Write.
  The host's object backup reads each documents bucket with a third, **Object Read**-only
  token (`DOCUMENTS_*` in `infra/backup/backup.env.example`).
- Documents bucket CORS (browser → R2 presigned PUT from the web origin, where vendors
  upload documents, and the console origin, where operators upload expert photos):

```json
[
  {
    "AllowedOrigins": ["https://pintell.example", "https://console.pintell.example"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["content-type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

- AWS SDK v3 adds checksum headers to presigned requests by default, which R2 CORS then
  rejects: the API's S3 client uses `requestChecksumCalculation: 'WHEN_REQUIRED'`.
- **Lifecycle is code**: `LIFECYCLE_RULES` in `packages/documents/src/storage/lifecycle.ts`
  is the documents bucket's whole configuration (a rule added in the dashboard is removed by
  the next apply):

  | Rule id                              | Prefix                | Action                                     |
  | ------------------------------------ | --------------------- | ------------------------------------------ |
  | `abort-incomplete-multipart-uploads` | (whole bucket)        | abort multipart uploads open for 1 day     |
  | `expire-staged-expert-photos`        | `experts/photos/new/` | delete 1 day after upload (abandoned form) |

  `uploads/` is deliberately absent: a vendor upload is processed in place and that is its
  permanent key, not a staging area. `documents/` is content-addressed and permanent. There
  is no unconfirmed-upload staging prefix to expire.

  Applying needs an R2 token with **Admin Read & Write** (bucket configuration is refused to
  the apps' object tokens). It is idempotent and reads the configuration back after writing:

  ```bash
  # From a checkout, any environment (S3_* of the target, admin token):
  S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com S3_BUCKET=pintell-documents-production \
  S3_ACCESS_KEY_ID=… S3_SECRET_ACCESS_KEY=… bun packages/documents/src/storage/lifecycle-cli.ts
  # With a released image instead of a checkout (host, or deploy.yml):
  bash infra/scripts/storage-lifecycle.sh ghcr.io/<owner>/pintell-api:<sha> [--check]
  bun run storage:lifecycle          # local MinIO from .env (no multipart rule: see below)
  ```

  `--check` only reports a difference (exit 1). deploy.yml applies the rules before promoting
  images when the environment has the `STORAGE_ADMIN_*` secrets; without them, apply by hand
  after creating a bucket and whenever `lifecycle.ts` changes. Keeping an account-wide admin
  token out of GitHub is a valid choice. MinIO has no multipart-abort rule (it rejects it)
  and aborts stale multipart uploads itself after 24 h, so locally only the photo rule applies.

- No lifecycle rule on the backups bucket: retention there is by count (`infra/backup/`),
  so a backup job that silently stopped can never go on to expire the last good sets.
- **Backups of objects** (weekly, `infra/backup/backup-objects.sh`): complete sets of
  `experts/photos/` and `uploads/` (user data with no other copy), newest 8, plus an
  append-only mirror of `documents/`. Legacy backed up its harvest volume for the same
  reason: a borrower's link often dies when the tender closes, so a harvested file cannot
  always be fetched again. Details and restore: infra/README.md, "Backups".

## Clerk (production instance)

1. Create the production instance for the web domain and add its DNS records in
   Cloudflare as **DNS only** (Clerk's CNAMEs must not be proxied).
2. Enable **Organizations** (a vendor company is an organization; roles `org:admin`,
   `org:member`). Leave **Force organization selection** off: operators work in the
   console without an organization, and the web's onboarding asks vendors to create one.
3. Webhook endpoint `https://<API_HOST>/v1/webhooks/clerk` for `user.*`, `organization.*`,
   `organizationMembership.*`; its signing secret is `CLERK_WEBHOOK_SIGNING_SECRET`.
4. `sk_live_…` → `CLERK_SECRET_KEY`; `pk_live_…` → `CLERK_PUBLISHABLE_KEY` and
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` in the production build-argument variables.
   `CLERK_AUTHORIZED_PARTIES` is derived from the hosts by the compose file.
5. **`CLERK_JWT_KEY`, strongly recommended**: the PEM public key (API keys → JWT public key),
   on one line with literal `\n`. The API then verifies session tokens without a network
   call; without it, every token whose key id it has not seen makes it fetch Clerk's JWKS,
   and in production it says so in a startup warning.

**First super-admin**: set `PLATFORM_SUPER_ADMIN_EMAILS=you@company` in the Dokploy
environment, deploy, sign up with that verified address; the `user.created` webhook writes
`platform#super_admin` to Permify. Then empty the variable and redeploy, so the list is not
a standing way in.

**Permify schema**: pushed by `migrate` on every deploy (see infra/README.md). To push by
hand: `docker exec <api-container> node /app/packages/authz/dist/scripts/push-schema.js`.

## Upstream feed (the change-feed mirror)

Pintell consumes a private upstream feed (its origin is `IFI_BASE_URL`, kept only in the
Dokploy environment) as described in [MIRROR.md](MIRROR.md). Off until configured:

1. Generate the client keys where only you can read them:
   `bunx ifi-sdk keygen --out pintell.private.json` (from `apps/worker`, which depends on
   `@ifi/sdk`). Send the aggregator's operator only the public registration it prints; they
   run `ifi-admin client create pintell --scopes notices:read,projects:read,awards:read,documents:read,documents:content,reference:read,changes:read,webhooks:manage --sources all`.
2. Dokploy environment of the stack (api and worker-core read it): `IFI_BASE_URL`,
   `IFI_CLIENT_ID` (from the operator), `IFI_CLIENT_KEYS` = the file's JSON on one line.
   Delete the local file. Rotating keys: generate a new pair, have it registered beside the
   old one, then replace `IFI_CLIENT_KEYS` and redeploy.
3. `MIRROR_MODE` (`off`, `shadow`, `write`) and `INGEST_ENABLED` move the rollout
   (docs/RUNBOOK.md, "Feed mirror"). worker-core consumes the `mirror` queue.
4. Once in shadow mode, register the webhook `https://<API_HOST>/v1/webhooks/feed` (MIRROR.md,
   "Rollout"). Cloudflare must pass `POST` with `Content-Type: application/jose` to it
   (no WAF rule challenging non-browser clients on that path).

The images carry the SDK from `vendor/ifi/` (see MIRROR.md, "Updating the SDK"); no
registry credentials are involved.

## Observability and model keys

- **Sentry**: one project per app (api, worker, web, console) → `SENTRY_DSN_API`,
  `_WORKER`, `_WEB`, `_CONSOLE` at runtime and `NEXT_PUBLIC_SENTRY_DSN` at build time.
  Release = `RELEASE` (the commit), environment = `APP_ENV`. Next source maps are uploaded
  during the image build with the `SENTRY_AUTH_TOKEN` secret (an org token with the
  `project:releases` scope) and must be deleted after upload so they are never served.
  Node services start with `--enable-source-maps`, so stack traces already name TS lines.
- **PostHog**: one project per environment, EU host. `POSTHOG_KEY` (server events) and
  `NEXT_PUBLIC_POSTHOG_KEY` (web).
- **Anthropic / Gemini**: separate keys per environment with provider-side spend limits;
  staging keys get low limits. Rotating a key = update Dokploy env + redeploy.
- **Claude**: every Claude call goes to Anthropic's API with `ANTHROPIC_API_KEY`; there is
  no other route. The default model is `claude-sonnet-5-5`; `EXTRACTION_MODEL`, `CHAT_MODEL`,
  `CHAT_FAST_MODEL` and `TOR_LETTER_MODEL` override it per task and must be Anthropic model
  ids: a dotted version (`claude-sonnet-5.5`) is read as the API's `claude-sonnet-5-5`, any
  other shape stops the boot, and so does an extraction model with no price in
  `MODEL_PRICES`.

## CI/CD configuration (GitHub)

| Kind                 | Name                                                                                                                 | Notes                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Repository secrets   | `DOKPLOY_URL`, `DOKPLOY_API_KEY`, `DOKPLOY_COMPOSE_ID_STAGING`, `DOKPLOY_COMPOSE_ID_PRODUCTION`                      | deploy.yml                                                 |
|                      | `SENTRY_AUTH_TOKEN`, `TURBO_TOKEN` (optional)                                                                        | images job / Turbo remote cache                            |
| Repository variables | `WEB_BUILD_ARGS_STAGING`, `WEB_BUILD_ARGS_PRODUCTION`, `CONSOLE_BUILD_ARGS_STAGING`, `CONSOLE_BUILD_ARGS_PRODUCTION` | `KEY=value` lines, see below                               |
|                      | `TURBO_TEAM`, `CI_CLERK_PUBLISHABLE_KEY` (optional)                                                                  |                                                            |
| Environments         | `staging`, `production` with variables `API_URL`, `WEB_URL`, `CONSOLE_URL`                                           | both: deployment branch `main` only; production: reviewers |
|                      | optional: variables `S3_ENDPOINT`, `S3_BUCKET`; secrets `STORAGE_ADMIN_ACCESS_KEY_ID`, `_SECRET_ACCESS_KEY`          | bucket lifecycle on deploy (R2 above); unset = skipped     |

Both environments must allow deployment from `main` only: a dispatch from any other branch
would run that branch's own deploy.yml with the environment's secrets, and no check inside
the workflow can stop a workflow file someone else wrote.

**Turbo remote cache.** Pull requests only read it (`TURBO_CACHE=local:rw,remote:r`), and their
image builds get no token at all: only a build publishing from main writes. Both are ci.yml
settings, which a branch of this repository can change in its own pull request (fork pull
requests get no secrets). A write-capable `TURBO_TOKEN` therefore belongs in a GitHub
environment limited to `main`, used by the jobs that run on main, with pull requests running
on a read-only token or none.

**Turbo cache without a token.** ci.yml's `verify` job carries turbo's local cache
(`.turbo/cache`) in the Actions cache: main saves it after every run, and every run, pull
requests included, starts from main's latest. GitHub scopes an Actions cache to the branch
that saved it, so a pull request's own entries are never read by main. One copy is: when
main merges exactly the tree a green pull request run checked, `verify` is skipped there
(tested-in-pr.sh), so that run's pruned cache, uploaded as its `turbo-cache` artifact, is
saved as main's by the `turbo-cache` job. It is the cache of the very tree main now holds,
built by the workflow merged with it; without it main's cache stopped at the last commit
that ran `verify`, and every later pull request rebuilt nearly everything. A cache hit
replays a task whose inputs did not change, so a task that reads a file outside its own
package must list it in its turbo.json `inputs` (`@pintell/worker#test` reads
`evaluation/goldset`), or a change to that file alone would not run it again.

**Database checks only when they can change.** The `database` job (migrations, seed, authz
schema, integration tests) runs when the change reaches the api or the worker image (the
workspaces they depend on included, `infra/scripts/affected-apps.mjs`), edits ci.yml, or
edits `infra/postgres/`. A change to the front ends or the UI kit alone skips it; such a
pull request still counts as fully checked for main (tested-in-pr.sh).

`WEB_BUILD_ARGS_PRODUCTION` example (public values only; they ship in the browser bundle):

```
NEXT_PUBLIC_SITE_URL=https://pintell.example
NEXT_PUBLIC_API_URL=https://api.pintell.example
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...
NEXT_PUBLIC_POSTHOG_KEY=phc_...
NEXT_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com
NEXT_PUBLIC_SENTRY_DSN=https://...ingest.de.sentry.io/...
SENTRY_ORG=pintell
SENTRY_PROJECT=web
```

The console blocks use `NEXT_PUBLIC_WEB_URL` instead of the site/PostHog lines. Protect
`main` with the checks `Format, lines, typecheck, lint, test, build`, `Migrations, seed and
authz schema on a clean database`, `Integration tests against PostgreSQL` and the six
`Image …` jobs.

**Integration tests** (`*.int.test.ts` in packages/db and packages/search) run the SQL that
unit tests only render: every tender filter, the token quota under 40 concurrent
reservations, the pgvector answer cache. `bun run test:int` creates a throwaway database
`pintell_it_<random>` on the `TEST_DATABASE_URL` server, migrates it from
`packages/db/migrations`, seeds it, runs the suites and drops it; the database the URL
names is only connected to, never written. The role needs CREATEDB and superuser (for the
`vector` extension): in CI the service's `postgres`, locally the dev compose user. The
regular `bun run test` skips them.

```bash
TEST_DATABASE_URL=postgres://pintell:pintell@localhost:5433/pintell bun run test:int
```

```powershell
$env:TEST_DATABASE_URL = 'postgres://pintell:pintell@localhost:5433/pintell'; bun run test:int
```

## Migrations: expand → migrate → contract

The old release keeps serving while `migrate` runs and until the new containers are
healthy, so every migration must work with both. Add columns nullable or with defaults,
backfill in a job, and drop or tighten in a later release once no running code reads the
old shape. A table rewrite (the legacy 87 s stored-tsvector lock) is scheduled, not shipped
in a routine deploy.

`migrate` (`packages/db/src/scripts/run-migrations.ts`) applies every pending migration in
**one transaction** and waits **at most 5 s for any lock** (`lock_timeout`). A statement
queued behind a long query would otherwise make every later reader of that table queue
behind it, an outage of the release still serving. On a lock timeout the transaction rolls
back whole and is tried again, five runs within about two minutes; if the lock never frees,
the deploy fails before any container is replaced (RUNBOOK.md, "Deploy failed"). Then the
seed reloads the reference data (idempotent) and the Permify schema is pushed.

Because of that transaction, a migration cannot contain `CREATE INDEX CONCURRENTLY`
(PostgreSQL refuses it inside a transaction block). A new index on a large table (`notices`,
`documents`, `chunks`, …) is built out of band, before the deploy that ships it:

1. In the generated migration, make the statement `CREATE INDEX IF NOT EXISTS "<name>" …`.
   CI, staging and fresh databases build it there, inside the transaction.
2. On production, and on any database where the table is large (`psql_`, RUNBOOK.md
   "Access"), build the identical index under the same name without blocking writes:
   `CREATE INDEX CONCURRENTLY IF NOT EXISTS "<name>" ON …;`.
3. Confirm it is valid: `SELECT indisvalid FROM pg_index WHERE indexrelid = '"<name>"'::regclass;`
   An interrupted concurrent build leaves an invalid index that `IF NOT EXISTS` would keep:
   `DROP INDEX CONCURRENTLY "<name>";` and build it again.
4. Deploy: the migration finds the index and does nothing.

## Rollback

- **Automatic**: when a step fails after an environment tag has moved (verification, the
  Dokploy deploy, or a retag the registry kept refusing), deploy.yml re-promotes the commit
  `deploy/<env>` pointed at before the deploy and verifies it. The job stays red. A promote
  that stopped at its checks (a missing image, a registry outage) moved nothing, so nothing
  is rolled back. Registry calls are retried on any error but "not found".
- **Manual**: run Deploy with `environment` and the previous `sha` (any green commit on
  main; Deploy refuses a commit main does not contain). No rebuild; the images already exist.
- **Database: never rolled back automatically.** Because migrations are expand-only, the
  previous release runs on the new schema. If a migration damaged data, restore the
  pre-deploy snapshot beside the live database and cut over (infra/README.md, "Restore").

## Scaling

- **API**: `API_REPLICAS` (stateless; Traefik balances across healthy replicas). Mind the
  connection budget.
- **Workers**: `WORKER_CORE_REPLICAS`, `WORKER_AI_REPLICAS`, or a new service with its own
  `WORKER_QUEUES` (e.g. `index` alone) when one queue needs isolation. Per-queue concurrency
  and rate limits live in `packages/jobs`, not in replica counts.
- **Vertical**: PostgreSQL is the first thing to outgrow the host; raise `PG_MEM_LIMIT` with
  `PG_SHARED_BUFFERS` (25 %) and `PG_EFFECTIVE_CACHE_SIZE` (75 %) together.

## Why not PM2, and why Upstash is optional

- **PM2 (R14)**: Docker and Dokploy already supervise, restart and collect logs. A second
  supervisor inside the container hides crashes from the orchestrator (the container stays
  "up" while the app restarts in a loop), duplicates logging, and gets between SIGTERM and
  Node, which breaks graceful shutdown. Each container runs one Node process under `tini`;
  scaling is replicas, not PM2 cluster mode.
- **Upstash (R13)**: BullMQ holds blocking connections and issues many round trips per job;
  a per-request, internet-hosted Redis is slow and priced per command for exactly that
  pattern, and an eviction there loses jobs. Queues, cache and rate limits use the stack's
  own Redis (`noeviction`, AOF). Upstash may serve edge rate limiting in the Next apps
  (`UPSTASH_REDIS_REST_URL/TOKEN`), where its HTTP API fits.
