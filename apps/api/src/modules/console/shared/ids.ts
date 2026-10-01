import { z } from 'zod';

/**
 * Rows we mint (roles, experts, categories, terms, requirements, documents)
 * are keyed by PostgreSQL UUIDs. The contract's `idSchema` also admits Clerk
 * ids; comparing such a value with a `uuid` column is a database error, so
 * these routes take the stricter shape and answer 400 instead of 500.
 */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuidSchema = z
  .string()
  .regex(UUID_PATTERN, 'Expected an identifier')
  .transform((value) => value.toLowerCase());

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
