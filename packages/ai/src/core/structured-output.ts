import type { z } from 'zod';

import type { AiFailure } from './failure.js';

export type ParseResult<T> = { ok: true; value: T } | ({ ok: false } & AiFailure);

/**
 * Parses a model's JSON answer with a Zod schema. The structured-output format
 * guarantees syntax, not the constraints it had to strip (lengths, bounds,
 * patterns), so every answer is validated here before it leaves the package.
 */
export function parseJsonAnswer<T>(text: string, schema: z.ZodType<T>): ParseResult<T> {
  let parsed: z.ZodSafeParseResult<T>;
  try {
    parsed = schema.safeParse(JSON.parse(text));
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return {
      ok: false,
      reason: 'invalid_json',
      message: `The answer is not JSON: ${error.message}`,
    };
  }
  if (!parsed.success) {
    return { ok: false, reason: 'invalid_output', message: summariseIssues(parsed.error) };
  }
  return { ok: true, value: parsed.data };
}

/** The first few issues, with paths, for logs and the console. */
export function summariseIssues(error: z.ZodError): string {
  const shown = error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`);
  const hidden = error.issues.length - shown.length;
  const more = hidden > 0 ? ` (+${String(hidden)} more)` : '';
  return `The answer does not match the schema: ${shown.join('; ')}${more}`;
}
