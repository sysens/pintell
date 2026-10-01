#!/usr/bin/env bash
# Restores one backup set into NEW databases beside the live ones and never touches the
# live databases:
#   restore.sh <env> daily|weekly|snapshot <stamp|latest>
#     daily/weekly  a set from R2 (downloaded unless already on the host)
#     snapshot      a pre-deploy snapshot from the stack's db-snapshots volume
# Result: databases pintell_r<digits> and permify_r<digits>, owned by the live roles.
#
# Use it for the monthly restore drill (a backup never restored is a hope, not a backup)
# and as step one of a real restore. The cut-over (stop writers, rename databases, start)
# is deliberately manual and written out in docs/RUNBOOK.md.
set -euo pipefail
umask 077

env_name="${1:?usage: restore.sh <env> daily|weekly|snapshot <stamp|latest>}"
tier="${2:?usage: restore.sh <env> daily|weekly|snapshot <stamp|latest>}"
which="${3:-latest}"
# shellcheck source=/dev/null
source "/etc/pintell/backup-${env_name}.env"
# shellcheck source=infra/backup/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

: "${BACKUP_PREFIX:?}"
LOCAL_DIR="${LOCAL_DIR:-/var/backups/pintell/${BACKUP_PREFIX}}"
init_postgres

case "$tier" in
  daily | weekly)
    init_remote
    if [ "$which" = latest ]; then
      which="$(rclone lsf --dirs-only "$REMOTE/$tier/" | sort | tail -n 1)"
      which="${which%/}"
      [ -n "$which" ] || die "no $tier backups under $REMOTE"
    fi
    set_dir="$LOCAL_DIR/$which"
    if [ ! -f "$set_dir/SHA256SUMS" ]; then
      log "downloading $REMOTE/$tier/$which"
      rclone copy "$REMOTE/$tier/$which" "/data/$which"
    fi
    (cd "$set_dir" && sha256sum --check --quiet SHA256SUMS) || die "checksum mismatch in $set_dir"
    source_of() { printf '/data/%s/%s.dump' "$which" "$1"; }
    ;;
  snapshot)
    # The volume is named <project>_db-snapshots; mount it read-only next to /data.
    volume="${COMPOSE_PROJECT}_db-snapshots"
    if [ "$which" = latest ]; then
      which="$(docker run --rm -v "$volume:/snapshots:ro" "$PG_IMAGE" \
        sh -c 'ls /snapshots | grep -- "-pintell.dump$" | sort | tail -n 1' \
        | sed -E 's/^pre-deploy-(.*)-pintell\.dump$/\1/')"
      [ -n "$which" ] || die "no pre-deploy snapshots in volume $volume"
    fi
    pg_tools() {
      docker run --rm -i --network "$PG_NETWORK" \
        -e PGHOST=pintell-postgres -e PGUSER=postgres -e PGPASSWORD \
        -v "$volume:/data:ro" "$PG_IMAGE" "$@"
    }
    source_of() { printf '/data/pre-deploy-%s-%s.dump' "$which" "$1"; }
    ;;
  *) die "tier must be daily, weekly or snapshot" ;;
esac

suffix="r$(tr -cd '0-9' <<<"$which")"
for db in pintell permify; do
  target="${db}_${suffix}"
  log "restoring $tier/$which $db -> $target"
  pg_tools psql --no-psqlrc -v ON_ERROR_STOP=1 --dbname=postgres \
    -c "CREATE DATABASE ${target} OWNER ${db}" \
    -c "REVOKE CONNECT, TEMPORARY ON DATABASE ${target} FROM PUBLIC"
  # As the superuser: the archive recreates the vector extension, which only a superuser
  # may create, and then hands every object to its original owner.
  pg_tools pg_restore --dbname="$target" --jobs=2 --exit-on-error "$(source_of "$db")"
  pg_tools psql --no-psqlrc -v ON_ERROR_STOP=1 --dbname="$target" -c 'ANALYZE' \
    -c 'SELECT relname AS "table", n_live_tup AS "rows" FROM pg_stat_user_tables
        ORDER BY n_live_tup DESC LIMIT 10'
done

log "restored into pintell_${suffix} and permify_${suffix}; live databases untouched."
log "compare the row counts above with production, then follow docs/RUNBOOK.md to cut over"
log "or drop them: DROP DATABASE pintell_${suffix}; DROP DATABASE permify_${suffix};"
