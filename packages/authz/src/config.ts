import type { AuthzConfig } from './client.js';

export type EnvSource = Readonly<Record<string, string | undefined>>;

const DEFAULT_TENANT = 't1';
const DEFAULT_TIMEOUT_MS = 5000;
const TRUE_VALUES = new Set(['true', '1', 'yes', 'on']);
const FALSE_VALUES = new Set(['false', '0', 'no', 'off']);

/** The Permify variables are missing or malformed. Values are never echoed: tokens are secrets. */
export class AuthzConfigError extends Error {
  override readonly name = 'AuthzConfigError';

  constructor(readonly problems: readonly string[]) {
    super(
      `Invalid Permify configuration:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`,
    );
  }
}

function read(source: EnvSource, key: string): string | undefined {
  const value = source[key]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

/**
 * Reads PERMIFY_ENDPOINT, PERMIFY_TENANT, PERMIFY_INSECURE, PERMIFY_API_TOKEN
 * and PERMIFY_TIMEOUT_MS with the same rules as the server-kit `permify` env
 * fragment, for the standalone `push-schema` script.
 */
export function authzConfigFromEnv(source: EnvSource): AuthzConfig {
  const problems: string[] = [];

  const endpoint = read(source, 'PERMIFY_ENDPOINT');
  if (endpoint === undefined) {
    problems.push('PERMIFY_ENDPOINT is required (host:port of the gRPC listener)');
  } else if (!/^[\w.-]+:\d{1,5}$/.test(endpoint)) {
    problems.push('PERMIFY_ENDPOINT must be host:port');
  }

  const tenantId = read(source, 'PERMIFY_TENANT') ?? DEFAULT_TENANT;
  if (!/^[a-zA-Z0-9-,]{1,64}$/.test(tenantId)) {
    problems.push('PERMIFY_TENANT may contain letters, digits, "-" and "," (at most 64)');
  }

  const insecureRaw = read(source, 'PERMIFY_INSECURE')?.toLowerCase();
  let insecure = false;
  if (insecureRaw !== undefined) {
    if (TRUE_VALUES.has(insecureRaw)) {
      insecure = true;
    } else if (!FALSE_VALUES.has(insecureRaw)) {
      problems.push('PERMIFY_INSECURE must be a boolean (true/false, 1/0, yes/no, on/off)');
    }
  }

  const timeoutRaw = read(source, 'PERMIFY_TIMEOUT_MS');
  const timeoutMs = timeoutRaw === undefined ? DEFAULT_TIMEOUT_MS : Number(timeoutRaw);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    problems.push('PERMIFY_TIMEOUT_MS must be an integer from 1 to 60000');
  }

  if (problems.length > 0 || endpoint === undefined) {
    throw new AuthzConfigError(problems);
  }
  return { endpoint, tenantId, insecure, timeoutMs, token: read(source, 'PERMIFY_API_TOKEN') };
}
