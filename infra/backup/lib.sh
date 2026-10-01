# Shared by backup.sh, restore.sh, backup-objects.sh and restore-objects.sh (sourced, never
# executed). All run on the Docker host as root, configured by /etc/pintell/backup-<env>.env
# (template: backup.env.example).

log() { printf '[%s %s] %s\n' "${0##*/}" "$(date -u +%H:%M:%SZ)" "$*"; }
die() {
  log "FAILED: $*" >&2
  exit 1
}

# Resolves the stack's Postgres container and image by compose labels: Dokploy names the
# project after its generated appName, so container names are not something to hard-code.
# The image is reused for pg_dump/pg_restore so client and server versions always match.
init_postgres() {
  : "${COMPOSE_PROJECT:?COMPOSE_PROJECT (Dokploy appName) is required}"
  : "${POSTGRES_SUPERUSER_PASSWORD:?}"
  local ids
  ids="$(docker ps -q \
    --filter "label=com.docker.compose.project=${COMPOSE_PROJECT}" \
    --filter "label=com.docker.compose.service=postgres")"
  [ -n "$ids" ] || die "no running postgres container in compose project ${COMPOSE_PROJECT}"
  [ "$(wc -l <<<"$ids")" -eq 1 ] || die "more than one postgres container in ${COMPOSE_PROJECT}"
  PG_IMAGE="$(docker inspect --format '{{.Config.Image}}' "$ids")"
  PG_NETWORK="${COMPOSE_PROJECT}_backend"
  export PGPASSWORD="$POSTGRES_SUPERUSER_PASSWORD"
}

# Postgres client tools in a throwaway container on the stack's internal network. The
# password is passed by variable name (-e PGPASSWORD), so it never appears in `ps`.
pg_tools() {
  docker run --rm -i --network "$PG_NETWORK" \
    -e PGHOST=pintell-postgres -e PGUSER=postgres -e PGPASSWORD \
    -v "${LOCAL_DIR:?}:/data" "$PG_IMAGE" "$@"
}

# rclone configured entirely from RCLONE_CONFIG_* variables; credentials never touch disk.
init_remote() {
  : "${R2_ACCOUNT_ID:?}" "${R2_ACCESS_KEY_ID:?}" "${R2_SECRET_ACCESS_KEY:?}"
  : "${R2_BUCKET:?}" "${BACKUP_PREFIX:?}"
  export RCLONE_CONFIG_R2_TYPE=s3
  export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
  export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
  export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  # The API token is scoped to this one bucket and may not create or inspect buckets.
  export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
  REMOTE="r2:${R2_BUCKET}/${BACKUP_PREFIX}"
  # Optional client-side encryption, so R2 only ever holds ciphertext. The value is the
  # output of `rclone obscure <passphrase>`; lose the passphrase and every backup is gone.
  if [ -n "${BACKUP_CRYPT_PASSWORD:-}" ]; then
    export RCLONE_CONFIG_SECURE_TYPE=crypt
    export RCLONE_CONFIG_SECURE_REMOTE="r2:${R2_BUCKET}"
    export RCLONE_CONFIG_SECURE_PASSWORD="$BACKUP_CRYPT_PASSWORD"
    # Names stay readable so retention can sort them; contents are encrypted.
    export RCLONE_CONFIG_SECURE_FILENAME_ENCRYPTION=off
    export RCLONE_CONFIG_SECURE_DIRECTORY_NAME_ENCRYPTION=false
    REMOTE="secure:${BACKUP_PREFIX}"
  fi
}

rclone() {
  local args=() name
  for name in $(compgen -e | grep '^RCLONE_CONFIG_'); do args+=(-e "$name"); done
  docker run --rm "${args[@]}" -v "${LOCAL_DIR:?}:/data" \
    "${RCLONE_IMAGE:-rclone/rclone:1.75}" "$@" </dev/null
}

# The documents bucket as the rclone remote `src` (same R2 account), with the credentials
# given: the backup job passes its Object Read token, so it can never change a live
# object; restore-objects.sh passes a write token supplied for that one command.
init_source() {
  : "${R2_ACCOUNT_ID:?}" "${DOCUMENTS_BUCKET:?}" "${1:?}" "${2:?}"
  export RCLONE_CONFIG_SRC_TYPE=s3
  export RCLONE_CONFIG_SRC_PROVIDER=Cloudflare
  export RCLONE_CONFIG_SRC_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  export RCLONE_CONFIG_SRC_ACCESS_KEY_ID="$1"
  export RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY="$2"
  export RCLONE_CONFIG_SRC_NO_CHECK_BUCKET=true
  SOURCE="src:${DOCUMENTS_BUCKET}"
}

# A dead-man switch (e.g. Healthchecks.io) alerts when the success ping stops arriving,
# which also covers the timer never firing. The failure ping is best effort: the unit's
# non-zero exit is already recorded by systemd.  heartbeat <url> [/fail]; no URL, no ping.
heartbeat() {
  [ -n "${1:-}" ] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null "$1${2:-}" || log "heartbeat ping failed: $1${2:-}"
}

# Set names (stamps) under $REMOTE/<tier>/. rclone exits 3 for a prefix that does not exist
# yet (before the first set of a tier); that is an empty list, anything else is an error.
list_sets() {
  local out status=0
  out="$(rclone lsf --dirs-only "$REMOTE/$1/")" || status=$?
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || die "cannot list $1 (rclone exit $status)"
  [ -z "$out" ] || printf '%s\n' "$out" | sed 's:/$::'
}

# Keeps the newest <keep> sets of a tier. Counting, not ageing: if backups silently
# stopped, age-based expiry would go on to delete the last good ones.
prune_remote() {
  local tier="$1" keep="$2" old
  list_sets "$tier" | sort -r | tail -n +"$((keep + 1))" \
    | while read -r old; do
      rclone purge "$REMOTE/$tier/$old"
      log "pruned $tier/$old"
    done
}
