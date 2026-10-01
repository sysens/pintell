// @pintell/db does not depend on zod (packages/db/package.json), so the one
// variable the scripts need is validated here by hand. Messages never echo the
// value: it carries the database password.

const POSTGRES_PROTOCOLS = new Set(['postgres:', 'postgresql:']);

/** Reads and validates DATABASE_URL, failing with a message that is safe to log. */
export function readDatabaseUrl(env: Readonly<Record<string, string | undefined>>): string {
  const value = env.DATABASE_URL?.trim();
  if (value === undefined || value === '') {
    throw new Error('DATABASE_URL is not set (see .env.example).');
  }
  if (!URL.canParse(value)) {
    throw new Error('DATABASE_URL is not a valid URL.');
  }
  const url = new URL(value);
  if (!POSTGRES_PROTOCOLS.has(url.protocol)) {
    throw new Error('DATABASE_URL must use the postgres:// or postgresql:// scheme.');
  }
  if (url.hostname === '' || url.pathname.length <= 1) {
    throw new Error('DATABASE_URL must name a host and a database.');
  }
  return value;
}
