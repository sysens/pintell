#!/usr/bin/env bash
# Nightly off-site backup of one stack's databases (pintell + permify) to Cloudflare R2.
# Runs on the Docker host from a systemd timer (pintell-backup@<env>.timer), outside the
# stack, so a broken deploy cannot also break the backups. Config: backup.env.example.
#
# Bucket layout:  <prefix>/daily/<stamp>/{pintell,permify}.dump,SHA256SUMS   newest 14 kept
#                 <prefix>/weekly/<stamp>/...  (server-side copy on WEEKLY_DAY) newest 8
# Retention counts sets instead of expiring by age: if backups silently stopped, age-based
# expiry would go on to delete the last good ones. The R2 bucket has no lifecycle rule for
# the same reason.
set -euo pipefail
umask 077
# shellcheck source=infra/backup/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

: "${BACKUP_PREFIX:?}"
LOCAL_DIR="${LOCAL_DIR:-/var/backups/pintell/${BACKUP_PREFIX}}"
KEEP_DAILY="${KEEP_DAILY:-14}"
KEEP_WEEKLY="${KEEP_WEEKLY:-8}"
KEEP_LOCAL="${KEEP_LOCAL:-2}"
WEEKLY_DAY="${WEEKLY_DAY:-7}" # ISO weekday, 7 = Sunday

trap 'status=$?; [ "$status" -eq 0 ] || heartbeat "${BACKUP_HEARTBEAT_URL:-}" /fail' EXIT

init_postgres
init_remote
mkdir -p "$LOCAL_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$LOCAL_DIR/$stamp"

for db in pintell permify; do
  file="/data/$stamp/$db.dump"
  log "dumping $db"
  # Custom format, gzip inside the archive, written to a real file: pg_restore can seek it
  # for parallel (-j) and single-table (-t) restores.
  pg_tools pg_dump --dbname="$db" --format=custom --compress=gzip:6 --file="$file.partial"
  # A readable table of contents is the minimum proof that this is a backup.
  pg_tools pg_restore --list "$file.partial" >/dev/null
  mv "$LOCAL_DIR/$stamp/$db.dump.partial" "$LOCAL_DIR/$stamp/$db.dump"
done
(cd "$LOCAL_DIR/$stamp" && sha256sum -- *.dump >SHA256SUMS)
log "dumped $(du -sh "$LOCAL_DIR/$stamp" | cut -f1)"

log "uploading to $REMOTE/daily/$stamp"
rclone copy "/data/$stamp" "$REMOTE/daily/$stamp"
# Verify what landed, not what was sent. Encrypted objects need cryptcheck: their stored
# hashes are of the ciphertext.
if [ -n "${BACKUP_CRYPT_PASSWORD:-}" ]; then
  rclone cryptcheck "/data/$stamp" "$REMOTE/daily/$stamp" --one-way
else
  rclone check "/data/$stamp" "$REMOTE/daily/$stamp" --one-way
fi
if [ "$(date -u +%u)" = "$WEEKLY_DAY" ]; then
  log "weekly copy"
  rclone copy "$REMOTE/daily/$stamp" "$REMOTE/weekly/$stamp"
fi

prune_remote daily "$KEEP_DAILY"
prune_remote weekly "$KEEP_WEEKLY"

# The newest sets stay on the host, so the common restore needs no download.
find "$LOCAL_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*' -printf '%f\n' \
  | sort -r | tail -n +"$((KEEP_LOCAL + 1))" \
  | while read -r old; do rm -rf -- "${LOCAL_DIR:?}/$old"; done

heartbeat "${BACKUP_HEARTBEAT_URL:-}"
log "backup $stamp complete"
