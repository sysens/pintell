#!/usr/bin/env bash
# Points the environment tag (staging | production) of all four images at one commit:
#   promote-images.sh <registry/namespace> <commit-sha> <environment>
# e.g. promote-images.sh ghcr.io/acme 3f2c…e1 production
#
# CI publishes api/worker as :<sha> and web/console as :<sha>-<environment> (their
# NEXT_PUBLIC_* values are compiled in), and only for commits on main whose whole CI run
# passed. So a missing source tag means "this commit never passed CI", and nothing moves.
# The copy is a registry-side manifest retag: no image is pulled or rebuilt, and the digest
# Dokploy pulls is byte-for-byte the one CI built.
set -euo pipefail

namespace="${1:?usage: promote-images.sh <registry/namespace> <sha> <environment>}"
sha="${2:?commit sha required}"
env_name="${3:?environment required}"

[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "sha must be a full 40-character commit SHA" >&2; exit 2; }
case "$env_name" in staging | production) ;; *) echo "environment must be staging or production" >&2; exit 2 ;; esac

source_ref() {
  case "$1" in
    api | worker) printf '%s/pintell-%s:%s' "$namespace" "$1" "$sha" ;;
    web | console) printf '%s/pintell-%s:%s-%s' "$namespace" "$1" "$sha" "$env_name" ;;
  esac
}

apps=(api worker web console)

# Check all four first: moving three tags and failing on the fourth would leave the
# environment tags pointing at two different releases.
for app in "${apps[@]}"; do
  ref="$(source_ref "$app")"
  docker buildx imagetools inspect "$ref" >/dev/null 2>&1 \
    || { echo "missing $ref: commit ${sha:0:12} was not published by a green CI run on main" >&2; exit 1; }
done

for app in "${apps[@]}"; do
  ref="$(source_ref "$app")"
  docker buildx imagetools create --tag "$namespace/pintell-$app:$env_name" "$ref"
  echo "promoted $ref -> $namespace/pintell-$app:$env_name"
done
