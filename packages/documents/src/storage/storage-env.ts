import { assertStorageConfig, type StorageConfig } from './config.js';

// The apps parse these variables with the `storageEnv` schema of
// @pintell/server-kit; this package's command-line entry points (which may
// not depend on server-kit) read the same names by hand. Messages name the
// variable, never its value.

type Env = Readonly<Record<string, string | undefined>>;

const TRUE = new Set(['true', '1', 'yes', 'on']);
const FALSE = new Set(['false', '0', 'no', 'off']);

function optional(env: Env, name: string): string | null {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? null : value;
}

function required(env: Env, name: string): string {
  const value = optional(env, name);
  if (value === null) {
    throw new Error(`${name} is not set (see .env.example).`);
  }
  return value;
}

function flag(env: Env, name: string, fallback: boolean): boolean {
  const value = optional(env, name)?.toLowerCase() ?? null;
  if (value === null) {
    return fallback;
  }
  if (!TRUE.has(value) && !FALSE.has(value)) {
    throw new Error(`${name} must be a boolean (true/false, 1/0, yes/no, on/off).`);
  }
  return TRUE.has(value);
}

/** `S3_*` as the apps read them; without `S3_ENDPOINT` the store is AWS S3 in `S3_REGION`. */
export function readStorageConfig(env: Env): StorageConfig {
  const region = optional(env, 'S3_REGION') ?? 'auto';
  const config: StorageConfig = {
    endpoint: optional(env, 'S3_ENDPOINT') ?? `https://s3.${region}.amazonaws.com`,
    region,
    bucket: required(env, 'S3_BUCKET'),
    accessKeyId: required(env, 'S3_ACCESS_KEY_ID'),
    secretAccessKey: required(env, 'S3_SECRET_ACCESS_KEY'),
    forcePathStyle: flag(env, 'S3_FORCE_PATH_STYLE', false),
  };
  assertStorageConfig(config);
  return config;
}
