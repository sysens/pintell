#!/usr/bin/env bash
# The OCI labels of a published image, as one JSON object ({} when it has none):
#   image-labels.sh <image-ref>
# One platform is published, so .Image is that platform's config; a multi-platform index
# answers with a map keyed by platform instead, and its first Linux image is read.
set -euo pipefail

docker buildx imagetools inspect "${1:?usage: image-labels.sh <image-ref>}" --format '{{json .Image}}' \
  | jq -c '
    if type != "object" then {}
    elif has("config") then .config.Labels // {}
    else [to_entries[] | select(.key | startswith("linux/")) | .value.config.Labels // {}] | first // {}
    end'
