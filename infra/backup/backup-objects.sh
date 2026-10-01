#!/usr/bin/env bash
# Weekly off-site backup of the object storage that has no other copy, from the documents
# bucket to the backups bucket. Runs on the Docker host from a systemd timer
# (pintell-backup-objects@<env>.timer), after that night's database backup, with the same
# /etc/pintell/backup-<env>.env (backup.env.example). Legacy archived its expert media and
# harvest volume in the weekly full backup; this is that, for R2.
#
# Bucket layout:  <prefix>/objects/weekly/<stamp>/experts/photos/...   newest KEEP_OBJECT_SETS
#                 <prefix>/objects/weekly/<stamp>/uploads/...
#                 <prefix>/objects/documents/...    append-only mirror (MIRROR_DOCUMENTS)
#
# - Expert photos and vendor uploads are user data. Every weekly set is complete on its own
#   (a restore needs one set), yet costs only what changed: objects the previous set holds
#   unchanged are copied server-side from it (--copy-dest). The staging folder
#   experts/photos/new/ is skipped; its lifecycle rule expires it after a day.
# - documents/ is content-addressed (key = SHA-256 of the bytes), so an object never
#   changes under its key and an append-only mirror is a complete backup. It is kept
#   because a harvested file often cannot be fetched again: the borrower's link dies when
#   the tender closes. Objects deliberately deleted from the live bucket stay mirrored.
# - A set is trusted only once its COMPLETE marker exists; a set that a failed run left
#   behind is removed by the next run and never counted, restored or used as a seed.
# - --metadata keeps Content-Type and x-amz-meta-* with each object, so a restored photo
#   is still served as an image.
set -euo pipefail
umask 077
# shellcheck source=infra/backup/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

: "${BACKUP_PREFIX:?}"
LOCAL_DIR="${LOCAL_DIR:-/var/backups/pintell/${BACKUP_PREFIX}}"
KEEP_OBJECT_SETS="${KEEP_OBJECT_SETS:-8}"
MIRROR_DOCUMENTS="${MIRROR_DOCUMENTS:-true}"
SET_PREFIXES=(experts/photos uploads)

trap 'status=$?; [ "$status" -eq 0 ] || heartbeat "${OBJECT_BACKUP_HEARTBEAT_URL:-}" /fail' EXIT

init_remote
init_source "${DOCUMENTS_ACCESS_KEY_ID:?}" "${DOCUMENTS_SECRET_ACCESS_KEY:?}"
mkdir -p "$LOCAL_DIR"
SETS="$REMOTE/objects/weekly"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"

# Exit 3 is "not found": the set has no marker. Any other failure stops the run, so a
# network error can never be mistaken for an incomplete set and purge a good one.
is_complete() {
  local status=0
  rclone lsf "$SETS/$1/COMPLETE" >/dev/null || status=$?
  [ "$status" -eq 0 ] && return 0
  [ "$status" -eq 3 ] || die "cannot read set $1 (rclone exit $status)"
  return 1
}

# rclone exits 3 when a source prefix holds no object yet (nothing uploaded so far).
copy_prefix() {
  local status=0
  rclone copy "$@" || status=$?
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || die "copy failed (rclone exit $status): $1"
  [ "$status" -eq 0 ] || log "nothing under $1 yet"
}

# Verify what landed, not what was sent. Encrypted objects have no comparable hash and a
# cryptcheck would download every source object, so those are compared by size.
check_prefix() {
  local mode=() status=0
  [ -z "${BACKUP_CRYPT_PASSWORD:-}" ] || mode=(--size-only)
  rclone check "$@" --one-way --fast-list "${mode[@]}" || status=$?
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || die "check failed (rclone exit $status): $1"
}

existing="$(list_sets objects/weekly | sort)"
previous=""
for set in $existing; do
  if is_complete "$set"; then
    previous="$set"
  else
    rclone purge "$SETS/$set"
    log "removed incomplete set $set"
  fi
done

for prefix in "${SET_PREFIXES[@]}"; do
  filters=()
  [ "$prefix" != experts/photos ] || filters=(--exclude 'new/**')
  seed=()
  [ -z "$previous" ] || seed=(--copy-dest "$SETS/$previous/$prefix")
  log "copying $prefix into objects/weekly/$stamp${previous:+ (unchanged objects from $previous)}"
  copy_prefix "$SOURCE/$prefix" "$SETS/$stamp/$prefix" --fast-list --metadata \
    "${filters[@]}" "${seed[@]}"
  check_prefix "$SOURCE/$prefix" "$SETS/$stamp/$prefix" "${filters[@]}"
done
rclone touch "$SETS/$stamp/COMPLETE"
log "objects/weekly/$stamp complete: $(rclone size --json "$SETS/$stamp" | tr -d '\n')"

if [ "$MIRROR_DOCUMENTS" = true ]; then
  log "mirroring documents"
  # Same key, same bytes: an object already mirrored at its size is never sent again.
  copy_prefix "$SOURCE/documents" "$REMOTE/objects/documents" --size-only --fast-list --metadata
  check_prefix "$SOURCE/documents" "$REMOTE/objects/documents"
fi

prune_remote objects/weekly "$KEEP_OBJECT_SETS"

heartbeat "${OBJECT_BACKUP_HEARTBEAT_URL:-}"
log "object backup $stamp complete"
