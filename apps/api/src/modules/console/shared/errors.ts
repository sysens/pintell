import { AppError } from '../../../common/errors/app-error.js';

/** A body or query field the contract accepts but this state or deployment cannot honour. */
export function invalidField(path: string, code: string, message: string): AppError {
  return new AppError('invalid', 400, message, { fields: [{ path, code }] });
}

/** The request is valid but conflicts with the resource's current state. */
export function conflict(message: string): AppError {
  return new AppError('conflict', 409, message);
}

/**
 * The PostgreSQL error behind a failure. Drizzle wraps driver errors in a
 * `DrizzleQueryError` whose `cause` is the postgres.js error carrying `code`
 * (SQLSTATE) and `constraint_name`; a few levels are followed, no more.
 */
function databaseError(error: Error): Error | null {
  let current: Error | null = error;
  for (let depth = 0; depth < 4 && current !== null; depth += 1) {
    if ('code' in current && typeof current.code === 'string') {
      return current;
    }
    current = current.cause instanceof Error ? current.cause : null;
  }
  return null;
}

function hasCode(error: Error, code: string): boolean {
  const cause = databaseError(error);
  return cause !== null && 'code' in cause && cause.code === code;
}

/** Unique-constraint violation (23505), optionally on one named constraint. */
export function isUniqueViolation(error: Error, constraint?: string): boolean {
  if (!hasCode(error, '23505')) {
    return false;
  }
  const cause = databaseError(error);
  return (
    constraint === undefined ||
    (cause !== null && 'constraint_name' in cause && cause.constraint_name === constraint)
  );
}

/** Foreign-key violation (23503): a referenced row vanished, or a row is still referenced. */
export function isForeignKeyViolation(error: Error): boolean {
  return hasCode(error, '23503');
}
