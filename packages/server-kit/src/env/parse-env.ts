import type { z } from 'zod';

/** `process.env`, or any map of variable names to raw values. */
export type EnvSource = Readonly<Record<string, string | undefined>>;

export interface EnvIssue {
  readonly variable: string;
  readonly message: string;
}

/**
 * The environment does not satisfy the app's schema. The message lists every
 * problem at once (fixing them one deploy at a time is slow) and names
 * variables only: values are never printed, because most of them are secrets.
 */
export class EnvValidationError extends Error {
  override readonly name = 'EnvValidationError';

  constructor(readonly issues: readonly EnvIssue[]) {
    const lines = issues.map((issue) => `  ${issue.variable}: ${issue.message}`);
    const noun = issues.length === 1 ? 'problem' : 'problems';
    super(`Invalid environment configuration (${issues.length} ${noun}):\n${lines.join('\n')}`);
  }
}

/**
 * Trims every value and treats a blank one as unset, so `SENTRY_DSN=` in an
 * env file means "not configured" rather than "configured as empty string".
 */
export function normaliseEnv(source: EnvSource): Record<string, string | undefined> {
  const normalised: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(source)) {
    const trimmed = value?.trim();
    normalised[key] = trimmed === '' ? undefined : trimmed;
  }
  return normalised;
}

/**
 * Validates the environment against `schema` and returns the typed result,
 * or throws an `EnvValidationError` naming every invalid variable.
 */
export function parseEnv<Schema extends z.ZodType>(
  schema: Schema,
  source: EnvSource = process.env,
): z.output<Schema> {
  const env = normaliseEnv(source);
  const result = schema.safeParse(env);
  if (result.success) {
    return result.data;
  }
  const issues = result.error.issues.map((issue): EnvIssue => {
    const variable = issue.path.map(String).join('.') || '(environment)';
    const missing = issue.code === 'invalid_type' && env[variable] === undefined;
    return { variable, message: missing ? 'is required' : issue.message };
  });
  throw new EnvValidationError(issues);
}
