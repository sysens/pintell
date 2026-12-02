#!/usr/bin/env bash
# Points the environment tag (staging | production) of all four images at one commit:
#   promote-images.sh <registry/namespace> <commit-sha> <environment>
# e.g. promote-images.sh ghcr.io/acme 3f2c…e1 production
#
# CI publishes api/worker as :<sha> and web/console as :<sha>-<environment> (their
# NEXT_PUBLIC_* values are compiled in), and only for commits on main whose whole CI run
# passed. So a source tag the registry reports as not found means "this commit never
# passed CI", and nothing moves. The copy is a registry-side manifest retag: no image is
# pulled or rebuilt, and the digest Dokploy pulls is byte-for-byte the one CI built.
#
# Any other registry error (a token, network or 5xx failure) is not a missing image: it is
# retried with a growing pause, and if it persists it is reported as a registry error with
# the registry's own words. On 2026-12-02 (Deploy run 46940346478) ghcr.io's token endpoint
# failed during a GitHub outage and the old check called a published image "missing".
#
# In GitHub Actions the script writes `moved=true` to $GITHUB_OUTPUT just before the first
# tag moves, so the deploy rolls back only when an environment tag was actually touched.
set -euo pipefail

namespace="${1:?usage: promote-images.sh <registry/namespace> <sha> <environment>}"
sha="${2:?commit sha required}"
env_name="${3:?environment required}"

[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "sha must be a full 40-character commit SHA" >&2; exit 2; }
case "$env_name" in staging | production) ;; *) echo "environment must be staging or production" >&2; exit 2 ;; esac

# Tries per registry call, and the first pause in seconds (doubled after each try):
# 5 tries wait 5 + 10 + 20 + 40 s, about a minute and a quarter, before giving up.
attempts="${PROMOTE_ATTEMPTS:-5}"
first_delay="${PROMOTE_RETRY_DELAY:-5}"

source_ref() {
  case "$1" in
    api | worker) printf '%s/pintell-%s:%s' "$namespace" "$1" "$sha" ;;
    web | console) printf '%s/pintell-%s:%s-%s' "$namespace" "$1" "$sha" "$env_name" ;;
  esac
}

# The registry's answer means the tag does not exist. A failed token request can also
# carry a 404, so an authorization failure is never read as "not found".
is_not_found() {
  local output="$1"
  if grep -qiE 'failed to authorize|oauth token|unexpected status|unauthorized|denied|timeout|connection|EOF|5[0-9][0-9] ' <<<"$output"; then
    return 1
  fi
  grep -qiE 'not found|manifest unknown|name unknown' <<<"$output"
}

last_error=""

# registry <command…>: runs a registry call, retrying any failure but "not found".
# Returns 0 on success, 3 when the registry says the tag does not exist, 1 when the
# registry kept failing; the last error is left in $last_error.
registry() {
  local try output delay="$first_delay"
  for ((try = 1; try <= attempts; try++)); do
    if output="$("$@" 2>&1)"; then
      [[ -z "$output" ]] || printf '%s\n' "$output"
      return 0
    fi
    last_error="$(printf '%s' "$output" | tail -n 3)"
    if is_not_found "$output"; then
      return 3
    fi
    if ((try < attempts)); then
      echo "registry error (try $try of $attempts), retrying in ${delay}s: ${last_error//$'\n'/ }" >&2
      sleep "$delay"
      delay=$((delay * 2))
    fi
  done
  return 1
}

apps=(api worker web console)

# Check all four first: moving three tags and failing on the fourth would leave the
# environment tags pointing at two different releases.
for app in "${apps[@]}"; do
  ref="$(source_ref "$app")"
  status=0
  registry docker buildx imagetools inspect "$ref" >/dev/null || status=$?
  case "$status" in
    0) ;;
    3)
      echo "missing $ref: commit ${sha:0:12} was not published by a green CI run on main (registry: ${last_error//$'\n'/ })" >&2
      exit 1
      ;;
    *)
      echo "registry error on $ref after $attempts tries, nothing moved: ${last_error//$'\n'/ }" >&2
      echo "The image may well exist; re-run the deploy once the registry answers (https://www.githubstatus.com)." >&2
      exit 1
      ;;
  esac
done

[[ -z "${GITHUB_OUTPUT:-}" ]] || echo "moved=true" >>"$GITHUB_OUTPUT"

for app in "${apps[@]}"; do
  ref="$(source_ref "$app")"
  if ! registry docker buildx imagetools create --tag "$namespace/pintell-$app:$env_name" "$ref"; then
    echo "registry error moving $namespace/pintell-$app:$env_name to $ref after $attempts tries: ${last_error//$'\n'/ }" >&2
    exit 1
  fi
  echo "promoted $ref -> $namespace/pintell-$app:$env_name"
done
