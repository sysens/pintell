#!/usr/bin/env bash
# Publishes an unchanged app's image for a new commit without building it:
#   reuse-image.sh <image> <base-tag> <build-args-hash> <new-tag>...
# The base commit's image is re-tagged registry-side, so its digest stays the same, Docker
# leaves the running container alone on deploy, and the app keeps reporting the commit it
# was built from (image-releases.sh tells the deploy which). Prints reused=true|false for
# $GITHUB_OUTPUT; false means "build it": the base image is missing, or it was built with
# other build arguments (a front end's public configuration lives in repository variables,
# which no diff of the code shows).
set -euo pipefail

image="${1:?usage: reuse-image.sh <image> <base-tag> <build-args-hash> <new-tag>...}"
base_tag="${2:?base tag required}"
args_hash="${3:?build arguments hash required}"
shift 3
(($# > 0)) || { echo "at least one new tag is required" >&2; exit 2; }

source_ref="$image:$base_tag"
here="$(dirname "$0")"
if ! labels="$(bash "$here/image-labels.sh" "$source_ref" 2>/dev/null)"; then
  echo "no $source_ref to reuse; building" >&2
  echo "reused=false"
  exit 0
fi
held="$(jq -r '.["org.pintell.build-args"] // empty' <<<"$labels")"
if [ "$held" != "$args_hash" ]; then
  echo "$source_ref was built with other build arguments; building" >&2
  echo "reused=false"
  exit 0
fi

tags=()
for tag in "$@"; do tags+=(--tag "$image:$tag"); done
docker buildx imagetools create "${tags[@]}" "$source_ref" >&2
echo "reused $source_ref as: $*" >&2
echo "reused=true"
