#!/usr/bin/env bash
# First-boot provisioning of the production Postgres volume. Mounted into
# /docker-entrypoint-initdb.d by docker-compose.prod.yml, so it runs exactly once, as the
# bootstrap superuser, before the server accepts TCP connections. CI runs the same file
# against its service container so migrations are proven under these privileges.
#
# Why this is not init.sql (which serves local development): production separates
# privileges, and the passwords come from the environment, which plain SQL cannot read.
#   pintell  owns database `pintell`; API, workers and migrations connect as it. It is not
#            a superuser, so a compromised app cannot read Permify's store, run
#            COPY ... PROGRAM or load untrusted extensions.
#   permify  owns database `permify` (the relationship store) and nothing else.
#   postgres (POSTGRES_USER) is used only by backups, snapshots and operators.
#
# pgvector is not a trusted extension, so only a superuser can create it. It is created
# here; migration 0000's `CREATE EXTENSION IF NOT EXISTS vector` then finds it and does
# nothing. pg_trgm and unaccent are trusted and stay with the migrations.
#
# The image's entrypoint *sources* .sh files that are not executable (a Windows checkout
# loses the bit), so everything runs in a subshell: shell options and exits cannot leak into
# the entrypoint, and a failure still returns non-zero and aborts initialisation.
(
  set -euo pipefail

  : "${POSTGRES_USER:?}"
  : "${PINTELL_DB_PASSWORD:?PINTELL_DB_PASSWORD must be set for first boot}"
  : "${PERMIFY_DB_PASSWORD:?PERMIFY_DB_PASSWORD must be set for first boot}"

  # psql variables (:'name') quote the passwords as literals; no value can break the SQL.
  psql -v ON_ERROR_STOP=1 --no-psqlrc --username "$POSTGRES_USER" --dbname postgres \
    --set app_password="$PINTELL_DB_PASSWORD" \
    --set permify_password="$PERMIFY_DB_PASSWORD" <<'SQL'
CREATE ROLE pintell LOGIN PASSWORD :'app_password';
CREATE ROLE permify LOGIN PASSWORD :'permify_password';

CREATE DATABASE pintell OWNER pintell;
CREATE DATABASE permify OWNER permify;

-- Owners keep CONNECT; everyone else (including each other) loses it.
REVOKE CONNECT, TEMPORARY ON DATABASE pintell FROM PUBLIC;
REVOKE CONNECT, TEMPORARY ON DATABASE permify FROM PUBLIC;

\connect pintell
CREATE EXTENSION IF NOT EXISTS vector;
-- Query statistics for slow-query triage (docs/RUNBOOK.md); the library is preloaded by
-- the server flags in docker-compose.prod.yml.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SQL

  echo "init-prod: roles and databases pintell/permify created, extension vector ready"
)
