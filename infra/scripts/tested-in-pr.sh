#!/usr/bin/env bash
# Whether main's HEAD is exactly what a green pull request run already checked.
#
#   bash infra/scripts/tested-in-pr.sh >> "$GITHUB_OUTPUT"
#
# Prints `tested=true` and `run=<id>` when HEAD is a merge commit whose tree is the tree a
# pull request run of its second parent (the merged head) recorded in its `tested-tree`
# artifact, and that run's `verify` job succeeded and its `database` job succeeded or was
# skipped because no change reached it (a pull request skips it for no other reason);
# `tested=false`
# otherwise. A pull request run checks out GitHub's merge of its head into its base, so the
# two trees are identical whenever main did not move between that run and the merge. Same
# tree, same files: the code, the lockfile and this workflow are what the run checked, so
# the checks would only repeat themselves. Anything else (a squash or rebase merge, a base
# that moved, a cancelled or failed run, an expired artifact) runs every check, as before.
#
# Only runs of the merged head count: an artifact from any other pull request is never
# compared, so one branch cannot vouch for another's code.
#
# Env: GH_TOKEN (actions: read), GITHUB_REPOSITORY, VERIFY_JOB, DATABASE_JOB (job names),
# REUSE_PR_CHECKS=false runs every check.
set -euo pipefail

say() { echo "$*" >&2; }

if [ "${REUSE_PR_CHECKS:-true}" = false ]; then
  say "REUSE_PR_CHECKS=false: every check runs"
  echo "tested=false"
  exit 0
fi
merged_head="$(git rev-parse -q --verify 'HEAD^2' || true)"
if [ -z "$merged_head" ]; then
  say "HEAD is not a merge commit: every check runs"
  echo "tested=false"
  exit 0
fi
tree="$(git rev-parse 'HEAD^{tree}')"
runs="$(gh run list --repo "$GITHUB_REPOSITORY" --workflow ci.yml --event pull_request \
  --commit "$merged_head" --status success --limit 5 --json databaseId --jq '.[].databaseId')"
for run in $runs; do
  dir="$(mktemp -d)"
  if ! gh run download "$run" --repo "$GITHUB_REPOSITORY" --name tested-tree --dir "$dir" >/dev/null 2>&1; then
    say "run $run: no tested-tree artifact"
    continue
  fi
  tested="$(tr -d '[:space:]' < "$dir/tested-tree.txt")"
  if [ "$tested" != "$tree" ]; then
    say "run $run checked tree ${tested:0:12}, HEAD has ${tree:0:12} (main moved in between)"
    continue
  fi
  # A green run whose checks were skipped proves nothing: `verify` must have succeeded, and
  # `database` too unless the run decided no change reached it.
  passed="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/jobs?per_page=100" --jq \
    "([.jobs[] | select(.name == \"$VERIFY_JOB\") | .conclusion] == [\"success\"])
     and ([.jobs[] | select(.name == \"$DATABASE_JOB\") | .conclusion]
       | length == 1 and (.[0] == \"success\" or .[0] == \"skipped\"))")"
  if [ "$passed" = true ]; then
    say "tree ${tree:0:12} passed every check in pull request run $run"
    echo "tested=true"
    echo "run=$run"
    exit 0
  fi
  say "run $run: verify or database did not succeed"
done
say "no green pull request run of ${merged_head:0:12} checked tree ${tree:0:12}: every check runs"
echo "tested=false"
