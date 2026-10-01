import {
  StandardSchemaValidationPipe,
  type StandardSchemaValidationPipeOptions,
} from '@nestjs/common';
import type { FieldError } from '@pintell/contracts';

type ExceptionFactory = NonNullable<StandardSchemaValidationPipeOptions['exceptionFactory']>;
/** One Standard Schema issue, as the Nest pipe hands it over. */
export type ValidationIssue = Parameters<ExceptionFactory>[0][number];

/** Cap on reported fields: a 10 000-item array of bad rows must not echo 10 000 errors. */
const MAX_FIELDS = 50;

/** A body, query or param failed its schema. Mapped to 400 `invalid` with `fields`. */
export class RequestValidationError extends Error {
  override readonly name = 'RequestValidationError';

  constructor(readonly fields: readonly FieldError[]) {
    super(`Request validation failed on ${fields.length} field(s)`);
  }
}

function pathOf(issue: ValidationIssue): string {
  return (issue.path ?? [])
    .map((segment) => String(typeof segment === 'object' ? segment.key : segment))
    .join('.');
}

/**
 * Zod issues carry their own `code` (`too_small`, `invalid_type`, …) beyond the
 * Standard Schema fields; clients map that code to a translated field message.
 */
function codeOf(issue: ValidationIssue): string {
  return 'code' in issue && typeof issue.code === 'string' ? issue.code : 'invalid';
}

export function toFieldErrors(issues: readonly ValidationIssue[]): FieldError[] {
  return issues.slice(0, MAX_FIELDS).map((issue) => ({ path: pathOf(issue), code: codeOf(issue) }));
}

/**
 * The global validation pipe: runs the schema given to `@Body({ schema })`,
 * `@Query({ schema })` or `@Param('id', { schema })` and returns the parsed (coerced,
 * defaulted, stripped) value, so handlers only ever see validated input.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    transform: true,
    exceptionFactory: (issues) => new RequestValidationError(toFieldErrors(issues)),
  });
}
