#!/usr/bin/env bash
# Points the branch Dokploy deploys from at one commit:
#   pin-deploy-branch.sh <environment> <commit-sha>
# Dokploy clones docker-compose.prod.yml and the ./infra files it mounts from the branch
# deploy/<environment>, not from main. Moving that branch to the commit whose images are
# being promoted keeps one release's stack definition and images together: a rollback to
# an older SHA brings its own compose file back instead of running today's file with
# yesterday's images. Needs GH_TOKEN with contents:write and GITHUB_REPOSITORY (Actions).
set -euo pipefail
env_name="${1:?usage: pin-deploy-branch.sh <environment> <sha>}"
sha="${2:?commit sha required}"
case "$env_name" in staging | production) ;; *) echo "environment must be staging or production" >&2; exit 2 ;; esac
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "sha must be a full 40-character commit SHA" >&2; exit 2; }
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY must be set}"
ref="heads/deploy/$env_name"

if gh api "repos/$repo/git/ref/$ref" >/dev/null 2>&1; then
  gh api -X PATCH "repos/$repo/git/refs/$ref" -f sha="$sha" -F force=true >/dev/null
else
  gh api -X POST "repos/$repo/git/refs" -f ref="refs/$ref" -f sha="$sha" >/dev/null
fi
echo "deploy/$env_name -> ${sha:0:12}"
