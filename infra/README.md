# Infrastructure

Everything the production stack needs besides the application images. The end-to-end
story (server, Cloudflare, Clerk, CI/CD) is in [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md);
incident playbooks are in [docs/RUNBOOK.md](../docs/RUNBOOK.md).

| Path                                     | Used by                 | Purpose                                                                   |
| ---------------------------------------- | ----------------------- | ------------------------------------------------------------------------- |
| `dokploy/stack.env.example`              | Dokploy Environment tab | Every variable `docker-compose.prod.yml` reads                            |
| `postgres/init-prod.sh`                  | postgres (first boot)   | Roles `pintell`/`permify`, their databases, the `vector` extension        |
| `postgres/pre-deploy-snapshot.sh`        | `db-snapshot` service   | `pg_dump` of both databases before every migration; newest 10 kept        |
| `postgres/init.sql`                      | docker-compose.dev.yml  | Local development only                                                    |
| `redis/redis.conf`                       | redis                   | `noeviction`, AOF, diagnostics                                            |
| `backup/backup.sh`, `lib.sh`             | systemd timer on host   | Nightly dump of both databases to R2, daily 14 / weekly 8                 |
| `backup/restore.sh`                      | operator                | Restores a backup or snapshot into new databases beside the live ones     |
| `backup/pintell-backup@.{service,timer}` | systemd                 | Schedules `backup.sh` per environment                                     |
| `backup/backup-objects.sh`               | systemd timer on host   | Weekly object backup: photo and upload sets (newest 8), documents mirror  |
| `backup/restore-objects.sh`              | operator                | Copies backed-up objects back, never over a live object; dry run default  |
| `backup/pintell-backup-objects@.*`       | systemd                 | Schedules `backup-objects.sh` per environment (Sundays 03:30 UTC)         |
| `scripts/storage-lifecycle.sh`           | deploy.yml, operators   | Applies the documents bucket lifecycle with a release's own rules         |
| `docker/daemon.json`                     | host Docker             | Log caps for every container, including Dokploy's own                     |
| `scripts/promote-images.sh`              | deploy.yml              | Moves the `staging`/`production` image tags to a green commit             |
| `scripts/promote-images.test.sh`         | CI, `bun run check`     | Tests `promote-images.sh` with a stand-in `docker` (missing vs. outage)   |
| `scripts/pin-deploy-branch.sh`           | deploy.yml              | Moves `deploy/<env>` (the branch Dokploy clones) to the deployed commit   |
| `scripts/dokploy-deploy.sh`              | deploy.yml              | Triggers the Dokploy compose deployment and waits for it                  |
| `scripts/verify-release.sh`              | deploy.yml, operators   | Proves through the public URLs that every component runs the expected SHA |
| `scripts/affected-apps.mjs`              | ci.yml                  | Which images a change can alter; the others are re-tagged, not rebuilt    |
| `scripts/reuse-image.sh`                 | ci.yml                  | Re-tags an unchanged app's image from the last green commit               |
| `scripts/boot-image.sh`                  | ci.yml                  | Starts each new image once before it is published                         |
| `scripts/image-labels.sh`                | reuse and releases      | Reads a published image's OCI labels                                      |
| `scripts/image-releases.sh`              | deploy.yml              | The commit each component reports (an unchanged one keeps its own)        |

## Dokploy setup (once per environment)

1. **Registry.** Settings → Registry → add `ghcr.io` with a GitHub user and a classic PAT
   limited to `read:packages`. Images are private; without this every pull fails.
2. **Project and environments.** One project `pintell` with environments `staging` and
   `production`. Shared, non-secret values may live at project level; secrets per
   environment.
3. **Compose service.** In the environment: Create → Compose, type **Docker Compose** (not
   Stack: the file relies on `depends_on` conditions, which Swarm ignores). Source: this
   Git repository, branch `deploy/<environment>` (e.g. `deploy/production`; deploy.yml moves
   it to the commit being deployed with `scripts/pin-deploy-branch.sh`, so the compose file
   always matches the images, rollbacks included), compose path `./docker-compose.prod.yml`. The Git source
   matters: the file bind-mounts scripts from `./infra`, which a pasted "Raw" compose lacks.
4. **Environment tab.** Fill in `dokploy/stack.env.example`. `STACK` must differ between
   environments (it names the Traefik routers); `IMAGE_TAG` is the environment name. For EBRD
   scraping, set `EBRD_EMAIL`, `EBRD_PASSWORD` and a proxy provider there (`WEBSHARE_API_KEY`,
   or `DECODO_USERNAME`, `DECODO_PASSWORD` and `DECODO_IP_COUNT`, or both): only `worker-core`
   receives them, and its startup log reports `ebrd.authentication: configured` and
   `ebrd.transport: webshare`, `decodo` or `webshare+decodo` without disclosing values.
5. **Domains tab: leave empty.** Routing is declared by labels in the compose file; a
   domain added in the UI would create a second, conflicting router.
6. **Leave "Isolated Deployment" and "Autodeploy" off.** The file joins `dokploy-network`
   itself, and deploys are triggered by GitHub Actions after CI, never by a bare push.
7. **API access.** Profile → API/CLI → generate a key for a dedicated Dokploy user that can
   deploy these two services only. Store it as the GitHub secret `DOKPLOY_API_KEY`; the
   compose ids (from the service URL) go to `DOKPLOY_COMPOSE_ID_STAGING`/`_PRODUCTION`.
8. **First deploy.** Nothing to switch: `migrate` runs the migrations, then the seed (the
   reference data the code relies on: canonical requirement keys, expert taxonomy, initial
   expert categories and quota policy), then pushes the Permify schema, on every deploy.
   The seed is idempotent; rows operators own are created once and never overwritten. A
   `RUN_SEED` variable left over from older templates is ignored.

## Backups

| What                        | Where                                     | Retention         |
| --------------------------- | ----------------------------------------- | ----------------- |
| `pintell` + `permify` dumps | R2 bucket `pintell-backups/<env>/daily`   | newest 14         |
| same, Sundays               | `pintell-backups/<env>/weekly`            | newest 8          |
| same, latest                | host `/var/backups/pintell/<env>`         | newest 2          |
| pre-deploy snapshots        | volume `<project>_db-snapshots`           | newest 10         |
| expert photos + uploads     | `pintell-backups/<env>/objects/weekly`    | newest 8          |
| `documents/` (harvested)    | `pintell-backups/<env>/objects/documents` | all (append-only) |

Redis is not backed up by design: it holds queues, cache and rate-limit counters. Its AOF
survives restarts; after a loss the schedulers are re-registered at worker boot and
anything in flight is re-derived from PostgreSQL. Keep the documents bucket's API token
scoped and never grant delete to anything but the API role that owns uploads.

R2 objects are backed up weekly by `backup-objects.sh` (Sundays after the database backup,
so the week's object set holds every key the Sunday database set refers to):

- `experts/photos/` (minus the `new/` staging folder) and `uploads/` are user data with no
  other copy. Each weekly set is complete, but objects unchanged since the previous set are
  copied server-side from it, so a week costs only what changed. A set counts only once its
  `COMPLETE` marker exists; a failed run's partial set is removed by the next run.
- `documents/` is content-addressed, so an append-only mirror is complete and cheap. It is
  kept (as legacy kept its harvest volume) because a borrower's link often dies when the
  tender closes; what was harvested cannot always be fetched again. Objects deliberately
  pruned from the live bucket stay in the mirror.
- Objects keep their `Content-Type` and `x-amz-meta-*` (rclone `--metadata`), so a restored
  photo is still served as an image. The documents bucket is read with an Object Read token.

Install on the host (as root, from a checkout of this repository):

```bash
install -d -m 0750 /usr/local/lib/pintell/backup /etc/pintell
install -m 0640 infra/backup/{backup.sh,restore.sh,backup-objects.sh,restore-objects.sh,lib.sh} \
  /usr/local/lib/pintell/backup/
install -m 0600 infra/backup/backup.env.example /etc/pintell/backup-production.env  # then edit
install -m 0644 infra/backup/pintell-backup@.{service,timer} \
  infra/backup/pintell-backup-objects@.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now pintell-backup@production.timer pintell-backup-objects@production.timer
systemctl start pintell-backup@production.service && journalctl -u pintell-backup@production -e
systemctl start pintell-backup-objects@production.service   # first run mirrors everything
journalctl -u pintell-backup-objects@production -e
```

The scripts are installed as copies, not run from Dokploy's clone, so a deploy that
re-clones the repository can never pull the backup job out from under a running dump.

## Restore

`restore.sh` never touches the live databases: it creates `pintell_r<stamp>` and
`permify_r<stamp>` and prints their largest tables. Run it monthly as a drill; a backup
that has never been restored is a hope, not a backup.

```bash
bash /usr/local/lib/pintell/backup/restore.sh production daily latest    # from R2
bash /usr/local/lib/pintell/backup/restore.sh production snapshot latest # pre-deploy
```

Cut-over, after comparing the printed counts with what you expect (a human decision):

```bash
P=<dokploy-app-name>; S=r20260101020000   # the suffix restore.sh printed
svc() { docker ps -q --filter "label=com.docker.compose.project=$P" --filter "label=com.docker.compose.service=$1"; }
for s in web console api worker-core worker-ai permify; do svc "$s" | xargs -r docker stop; done
docker exec -i "$(svc postgres)" psql -U postgres -v ON_ERROR_STOP=1 <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
 WHERE datname IN ('pintell', 'permify') AND pid <> pg_backend_pid();
ALTER DATABASE pintell RENAME TO pintell_before_restore;
ALTER DATABASE permify RENAME TO permify_before_restore;
ALTER DATABASE pintell_$S RENAME TO pintell;
ALTER DATABASE permify_$S RENAME TO permify;
SQL
```

Then redeploy from Dokploy: `migrate` brings the restored schema up to the running
release. Keep the `*_before_restore` databases until the restore is confirmed, then drop
them. Jobs queued in Redis may reference rows that no longer exist; they fail, land in the
failed set, and can be discarded (docs/RUNBOOK.md, "Failed jobs").

Objects: `restore-objects.sh` copies from a weekly set (photos, uploads) and the documents
mirror back into the documents bucket with `--ignore-existing`, so a live object is never
overwritten. Without `APPLY=1` it only lists what it would copy: that is the monthly drill.
The backup's documents token is read-only, so a real run takes the API's write token for
that one command. Pick the object set of the same week as the database backup restored.

```bash
bash /usr/local/lib/pintell/backup/restore-objects.sh production latest            # dry run
APPLY=1 RESTORE_ACCESS_KEY_ID=… RESTORE_SECRET_ACCESS_KEY=… \
  bash /usr/local/lib/pintell/backup/restore-objects.sh production 20260920T033512Z experts/photos
```

## Permify

- **Version** `v1.7.6`, pinned identically in `docker-compose.prod.yml` and CI. An upgrade
  runs Permify's own migrations on start, and Permify restarts in parallel with
  `db-snapshot`, so run a backup by hand (`systemctl start pintell-backup@production`)
  before deploying a version bump.
- **Store**: database `permify`, role `permify`, pool of 10 connections (part of the
  `max_connections` budget). Garbage collection keeps 30 days of tuple history.
- **Authentication**: preshared key `PERMIFY_API_TOKEN`, sent by the apps as a bearer token.
  The gRPC health service is exempt, which is what the healthcheck relies on.
- **Schema**: `packages/authz/schema.perm` is written by the `migrate` service on every
  deploy. Each write creates a schema version; clients use the latest.
- **Tenant**: `t1` (Permify's default). The HTTP gateway is disabled; everything is gRPC.
