import {
  countrySchema,
  httpUrlSchema,
  isoDateSchema,
  type JsonObject,
  type JsonValue,
  type Money,
  projectIdSchema,
  slugSchema,
} from '@pintell/contracts';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';

/*
 * Guards between stored values and the wire schemas. Every response passes
 * its contracts schema on the way out, and one scraped `javascript:` link or a
 * currency printed as "Kyrgyzstan Som" would otherwise fail the whole payload:
 * a value that cannot be sent as specified is sent as null (PACKAGES.md,
 * "Server obligations").
 */

/** An http(s) URL the contract accepts, or null. */
export function httpUrlOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = httpUrlSchema.safeParse(value.trim());
  return parsed.success ? parsed.data : null;
}

/** A contract slug, or null (over-long or empty after folding). */
export function slugOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return slugSchema.safeParse(value).success ? value : null;
}

/** An upstream project id the contract accepts (`P123456`), or null. */
export function projectIdOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return projectIdSchema.safeParse(value).success ? value : null;
}

export function countryOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = countrySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The primary country first, then every other listed one; blanks and duplicates dropped. */
export function countryList(primary: string | null, listed: readonly string[]): string[] {
  const seen = new Set<string>();
  const countries: string[] = [];
  for (const raw of [primary, ...listed]) {
    const country = countryOrNull(raw);
    if (country !== null && !seen.has(country.toLowerCase())) {
      seen.add(country.toLowerCase());
      countries.push(country);
    }
  }
  return countries;
}

const ISO_CURRENCY = /^[A-Z]{3}$/;

/**
 * A numeric column (decimal string) and its currency as `Money`, or null.
 * Award notices print some currencies by name; those have no ISO code to
 * send and are omitted rather than guessed.
 */
export function moneyOrNull(
  amount: string | number | null | undefined,
  currency: string | null | undefined,
): Money | null {
  if (amount === null || amount === undefined || currency === null || currency === undefined) {
    return null;
  }
  const code = currency.trim().toUpperCase();
  const value = typeof amount === 'number' ? amount : Number(amount);
  return ISO_CURRENCY.test(code) && Number.isFinite(value)
    ? { amount: value, currency: code }
    : null;
}

export function isoDateOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const date = value.slice(0, 10);
  return isoDateSchema.safeParse(date).success ? date : null;
}

/** Text or null when blank; cut to `max` characters (contract bounds). */
export function textOrNull(value: string | null | undefined, max = 10_000): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed.slice(0, max);
}

/** E-mail-sized text: longer values are parse artefacts, not addresses. */
export function emailOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' || trimmed.length > 320 ? null : trimmed;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Document ids are UUIDs in the database while the contract's `idSchema` is
 * wider. Anything else cannot name a row, and would make PostgreSQL reject the
 * query ("invalid input syntax for type uuid") — so it is simply not found.
 */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** The guards have already required an active organization; this narrows the type. */
export function organizationOf(principal: Principal): string {
  if (principal.organizationId === null) {
    throw new AppError('organization_required', 403);
  }
  return principal.organizationId;
}

type KeyPart = string | number | boolean | readonly string[] | null | undefined;

function keyValue(value: Exclude<KeyPart, undefined>): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  return [...value];
}

/** A validated query as a cache key: undefined members dropped, lists copied. */
export function cacheKeyOf(query: Readonly<Record<string, KeyPart>>): JsonObject {
  const key: JsonObject = {};
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) {
      key[name] = keyValue(value);
    }
  }
  return key;
}
