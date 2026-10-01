#!/usr/bin/env bash
# Copies backed-up objects into the documents bucket, never over an object that is there:
#   restore-objects.sh <env> <stamp|latest> [experts/photos|uploads|documents ...]
# Prefixes default to all three: photos and uploads from the weekly set, documents from the
# append-only mirror. Without APPLY=1 it is a dry run that lists what would be copied, which
# is also the monthly drill. The backup job's documents token is read-only, so a real run
# takes a write token for the documents bucket (the API's) for this one command:
#   APPLY=1 RESTORE_ACCESS_KEY_ID=… RESTORE_SECRET_ACCESS_KEY=… restore-objects.sh production latest
# Restoring rows that point at these keys is the database restore (restore.sh); pick the
# object set of the same week as the database backup.
set -euo pipefail
umask 077

env_name="${1:?usage: restore-objects.sh <env> <stamp|latest> [prefix ...]}"
which="${2:?usage: restore-objects.sh <env> <stamp|latest> [prefix ...]}"
shift 2
prefixes=("$@")
[ "${#prefixes[@]}" -gt 0 ] || prefixes=(experts/photos uploads documents)
# shellcheck source=/dev/null
source "/etc/pintell/backup-${env_name}.env"
# shellcheck source=infra/backup/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

: "${BACKUP_PREFIX:?}"
LOCAL_DIR="${LOCAL_DIR:-/var/backups/pintell/${BACKUP_PREFIX}}"
mkdir -p "$LOCAL_DIR"
init_remote
mode=(--dry-run)
label="dry run"
if [ "${APPLY:-}" = 1 ]; then
  init_source "${RESTORE_ACCESS_KEY_ID:?APPLY=1 needs a documents bucket write token}" \
    "${RESTORE_SECRET_ACCESS_KEY:?APPLY=1 needs a documents bucket write token}"
  mode=()
  label=copying
else
  init_source "${DOCUMENTS_ACCESS_KEY_ID:?}" "${DOCUMENTS_SECRET_ACCESS_KEY:?}"
fi
SETS="$REMOTE/objects/weekly"

if [ "$which" = latest ]; then
  which=""
  sets="$(list_sets objects/weekly | sort -r)"
  for set in $sets; do
    if rclone lsf "$SETS/$set/COMPLETE" >/dev/null 2>&1; then
      which="$set"
      break
    fi
  done
  [ -n "$which" ] || die "no complete object set under $SETS"
fi
rclone lsf "$SETS/$which/COMPLETE" >/dev/null || die "set $which is missing or incomplete"

for prefix in "${prefixes[@]}"; do
  case "$prefix" in
    experts/photos | uploads) from="$SETS/$which/$prefix" ;;
    documents) from="$REMOTE/objects/documents" ;;
    *) die "prefix must be experts/photos, uploads or documents" ;;
  esac
  log "$label: $from -> $SOURCE/$prefix (existing objects are kept)"
  status=0
  rclone copy "$from" "$SOURCE/$prefix" --ignore-existing --metadata --fast-list "${mode[@]}" \
    || status=$?
  # Exit 3: the backup holds nothing under this prefix (nothing had been uploaded).
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || die "copy failed (rclone exit $status): $from"
done

[ "${#mode[@]}" -eq 0 ] || log "dry run only; APPLY=1 with RESTORE_* credentials copies for real"
