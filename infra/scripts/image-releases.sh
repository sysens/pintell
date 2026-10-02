#!/usr/bin/env bash
# The release each component of a commit's images will report, for verify-release.sh:
#   image-releases.sh <registry/namespace> <commit-sha> <environment>
# prints API_RELEASE=…, WORKER_RELEASE=…, WEB_RELEASE=… and CONSOLE_RELEASE=… lines.
#
# CI rebuilds only the images a commit changed and re-tags the others from the commit before
# (infra/scripts/affected-apps.mjs), so an unchanged app keeps running, and reporting, the
# commit it was built from. That commit is the image's OCI revision label, set at build time
# from the same GIT_SHA the app reports. An image without the label is expected to report
# the commit itself, so verification still fails closed on a stale container.
set -euo pipefail

namespace="${1:?usage: image-releases.sh <registry/namespace> <sha> <environment>}"
sha="${2:?commit sha required}"
env_name="${3:?environment required}"

[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "sha must be a full 40-character commit SHA" >&2; exit 2; }

here="$(dirname "$0")"
revision() {
  bash "$here/image-labels.sh" "$1" | jq -r '.["org.opencontainers.image.revision"] // empty'
}

for app in api worker web console; do
  case "$app" in
    api | worker) ref="$namespace/pintell-$app:$sha" ;;
    web | console) ref="$namespace/pintell-$app:$sha-$env_name" ;;
  esac
  release="$(revision "$ref")"
  if [[ ! "$release" =~ ^[0-9a-f]{40}$ ]]; then
    echo "::warning::$ref has no revision label; expecting it to report ${sha:0:12}" >&2
    release="$sha"
  fi
  [ "$release" = "$sha" ] || echo "$app reuses the image built from ${release:0:12}" >&2
  printf '%s_RELEASE=%s\n' "${app^^}" "$release"
done
