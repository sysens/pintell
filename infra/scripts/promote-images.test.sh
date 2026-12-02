#!/usr/bin/env bash
# Tests for promote-images.sh with a stand-in `docker` on PATH (no registry, no Docker):
#   bash infra/scripts/promote-images.test.sh
# STUB_FAIL lists failures as `verb|ref substring|times|message` lines: the stub fails that
# many times (-1: always) with the message, then succeeds.
# Assertions are strings `expect` evaluates, so they read $status and $out unexpanded.
# shellcheck disable=SC2016,SC2034
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
script="$here/promote-images.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/bin"
cat >"$work/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "$*" >>"$STUB_DIR/calls"
verb="$3"
ref="${*: -1}"
key="$(printf '%s %s' "$verb" "$ref" | tr -c 'a-zA-Z0-9' '_')"
count=$(($(cat "$STUB_DIR/$key" 2>/dev/null || echo 0) + 1))
echo "$count" >"$STUB_DIR/$key"
while IFS='|' read -r fail_verb part times message; do
  [[ -n "$fail_verb" ]] || continue
  if [[ "$fail_verb" == "$verb" && "$ref" == *"$part"* ]] && ((times < 0 || count <= times)); then
    echo "$message" >&2
    exit 1
  fi
done <<<"${STUB_FAIL:-}"
[[ "$verb" != inspect ]] || echo "Name: $ref"
exit 0
STUB
chmod +x "$work/bin/docker"

SHA=0676faf75bed380ef20296016c83aed9e2e1ceb9
NOT_FOUND="ERROR: ghcr.io/acme/pintell-worker:$SHA: not found"
TOKEN="ERROR: failed to authorize: failed to fetch oauth token: unexpected status from GET request to https://ghcr.io/token?scope=repository%3Aacme%2Fpintell-worker%3Apull: 404 Not Found"

failures=0
status=0
out=""

# run_case <STUB_FAIL lines>: runs the script in a clean stub directory.
run_case() {
  export STUB_DIR="$work/case"
  rm -rf "$STUB_DIR" && mkdir -p "$STUB_DIR"
  : >"$STUB_DIR/calls"
  : >"$STUB_DIR/github_output"
  status=0
  out="$(STUB_FAIL="$1" PATH="$work/bin:$PATH" PROMOTE_RETRY_DELAY=0 PROMOTE_ATTEMPTS=3 \
    GITHUB_OUTPUT="$STUB_DIR/github_output" bash "$script" ghcr.io/acme "$SHA" production 2>&1)" || status=$?
}

expect() {
  local name="$1" condition="$2"
  if eval "$condition"; then
    echo "ok   $name"
  else
    echo "FAIL $name ($condition)"
    while IFS= read -r line; do echo "     | $line"; done <<<"$out"
    failures=$((failures + 1))
  fi
}

creates() { grep -c ' create ' "$STUB_DIR/calls" || true; }

run_case ""
expect "promotes all four images" '[[ $status == 0 && $(creates) == 4 ]]'
expect "web and console come from their environment's build" "grep -q 'pintell-web:$SHA-production' \"\$STUB_DIR/calls\""
expect "tells the workflow a tag moved" 'grep -qx "moved=true" "$STUB_DIR/github_output"'

run_case "inspect|pintell-worker|-1|$NOT_FOUND"
expect "a tag the registry does not hold is missing" '[[ $status == 1 && $out == *"missing ghcr.io/acme/pintell-worker"* ]]'
expect "a missing image moves nothing" '[[ $(creates) == 0 && ! -s $STUB_DIR/github_output ]]'
expect "not found is not retried" "[[ \$(grep -c 'inspect ghcr.io/acme/pintell-worker' \"\$STUB_DIR/calls\") == 1 ]]"

run_case "inspect|pintell-worker|2|$TOKEN"
expect "a passing token failure is retried, then the deploy goes on" '[[ $status == 0 && $(creates) == 4 ]]'
expect "each retry is said" '[[ $out == *"registry error (try 1 of 3)"* && $out == *"(try 2 of 3)"* ]]'

run_case "inspect|pintell-worker|-1|$TOKEN"
expect "a lasting token failure is a registry error, even with a 404 in it" \
  '[[ $status == 1 && $out == *"registry error on ghcr.io/acme/pintell-worker"* && $out != *"missing "* ]]'
expect "a registry error moves nothing" '[[ $(creates) == 0 && ! -s $STUB_DIR/github_output ]]'
expect "the registry's words are kept" '[[ $out == *"failed to fetch oauth token"* ]]'

run_case "create|pintell-api:$SHA|1|ERROR: unexpected status: 503 Service Unavailable"
expect "a failed retag is retried" '[[ $status == 0 && $(creates) == 5 && $out == *"promoted ghcr.io/acme/pintell-console"* ]]'

run_case "create|pintell-web|-1|ERROR: unexpected status: 503 Service Unavailable"
expect "a retag that keeps failing stops, after saying a tag moved" \
  '[[ $status == 1 && $out == *"registry error moving ghcr.io/acme/pintell-web:production"* ]] && grep -qx "moved=true" "$STUB_DIR/github_output"'

if ((failures > 0)); then
  echo "$failures promote-images.sh test(s) failed" >&2
  exit 1
fi
echo "promote-images.sh: all tests passed"
