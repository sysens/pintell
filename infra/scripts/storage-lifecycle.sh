#!/usr/bin/env bash
# Applies the documents bucket's lifecycle rules (packages/documents/src/storage/lifecycle.ts)
# with the CLI inside an API image, so the rules applied are exactly that commit's:
#   storage-lifecycle.sh <api-image> [--check]
# e.g. storage-lifecycle.sh ghcr.io/acme/pintell-api:3f2c…e1
#
# Environment: S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY. On R2 the key
# must come from a token with "Admin Read & Write": bucket configuration is refused to the
# object-scoped token the apps use. Idempotent: a bucket already matching is not written.
# `--check` only reports a difference (exit 1). deploy.yml runs it before promoting images,
# so a failure leaves the running release untouched; operators run it after creating a bucket.
set -euo pipefail

image="${1:?usage: storage-lifecycle.sh <api-image> [--check]}"
shift
for name in S3_ENDPOINT S3_BUCKET S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY; do
  [ -n "${!name:-}" ] || { echo "$name is not set" >&2; exit 2; }
done

# Variables are passed by name (-e VAR), so the credentials never appear in `ps`; an unset
# optional one (S3_REGION, S3_FORCE_PATH_STYLE) stays unset and takes the apps' default.
docker run --rm \
  -e S3_ENDPOINT -e S3_BUCKET -e S3_ACCESS_KEY_ID -e S3_SECRET_ACCESS_KEY \
  -e S3_REGION -e S3_FORCE_PATH_STYLE \
  "$image" node /app/packages/documents/dist/storage/lifecycle-cli.js "$@"
