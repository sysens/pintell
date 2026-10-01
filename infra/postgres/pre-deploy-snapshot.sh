#!/usr/bin/env bash
# Pre-deploy restore point, run by the one-off `db-snapshot` service in
# docker-compose.prod.yml before `migrate`. No dump, no deploy: a non-zero exit stops
# compose before any migration runs or any container is replaced (legacy D62).
#
# The snapshots stay on the host volume `db-snapshots` for a fast restore after a bad
# migration; off-site copies are the nightly job's (infra/backup/backup.sh). Restoring is a
# human decision (docs/RUNBOOK.md): reversing a migration and restoring over live data are
# two different kinds of data loss.
set -euo pipefail

: "${PGPASSWORD:?}"
# The superuser, over the stack-private alias of the stack's own Postgres.
export PGHOST="${PGHOST:-pintell-postgres}" PGUSER="${PGUSER:-postgres}"
dir="${SNAPSHOT_DIR:-/snapshots}"
keep="${SNAPSHOT_KEEP:-10}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"

# A dump that dies half-way (disk full, server restart) must never look complete.
trap 'rm -f "$dir"/*.partial' EXIT

for db in pintell permify; do
  out="$dir/pre-deploy-$stamp-$db.dump"
  # Custom format with gzip inside the archive rather than piped through gzip: pg_restore
  # can then seek it (parallel -j, single-table -t, --list) without unpacking first.
  pg_dump --dbname="$db" --format=custom --compress=gzip:6 --file="$out.partial"
  # Reading the table of contents back proves the archive is complete and parseable.
  pg_restore --list "$out.partial" >/dev/null
  mv "$out.partial" "$out"
  echo "snapshot: $out ($(du -h "$out" | cut -f1))"
done

# Keep the newest $keep per database. Names sort by time, so this needs no mtime trust.
for db in pintell permify; do
  find "$dir" -maxdepth 1 -name "pre-deploy-*-$db.dump" -printf '%f\n' \
    | sort -r | tail -n +"$((keep + 1))" \
    | while read -r old; do rm -f -- "$dir/$old"; echo "pruned: $old"; done
done
