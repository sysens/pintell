export type QueryPrimitive = string | number | boolean | Date;
export type QueryValue = QueryPrimitive | readonly QueryPrimitive[] | null | undefined;
export type QueryParams = Readonly<Record<string, QueryValue>>;

/** Code-unit order: identical on every runtime and locale, unlike `localeCompare`. */
function compareCodeUnits(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function isList(
  value: QueryPrimitive | readonly QueryPrimitive[],
): value is readonly QueryPrimitive[] {
  return Array.isArray(value);
}

/** One value on the wire, or null for a value that means "no filter" (an empty string). */
function encodeValue(key: string, value: QueryPrimitive): string | null {
  if (typeof value === 'string') {
    return value === '' ? null : value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError(`Query parameter "${key}" is not a finite number`);
    }
    return String(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (Number.isNaN(value.getTime())) {
    throw new TypeError(`Query parameter "${key}" is an invalid date`);
  }
  return value.toISOString();
}

function encodeValues(key: string, value: QueryPrimitive | readonly QueryPrimitive[]): string[] {
  if (!isList(value)) {
    const single = encodeValue(key, value);
    return single === null ? [] : [single];
  }
  const encoded = new Set<string>();
  for (const item of value) {
    const text = encodeValue(key, item);
    if (text !== null) {
      encoded.add(text);
    }
  }
  return [...encoded].sort(compareCodeUnits);
}

/**
 * Serialises query parameters deterministically, because the API and the edge
 * cache key responses by URL: keys are sorted, list values repeat the key and
 * are sorted and de-duplicated (every list parameter is a set), booleans are
 * `true`/`false`, dates are ISO instants, and undefined, null, empty strings
 * and empty lists are omitted. Returns the string without a leading `?`.
 */
export function serializeQuery(params: QueryParams | undefined): string {
  if (params === undefined) {
    return '';
  }
  const pairs: string[] = [];
  for (const key of Object.keys(params).sort(compareCodeUnits)) {
    const value = params[key];
    if (value === undefined || value === null) {
      continue;
    }
    for (const text of encodeValues(key, value)) {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(text)}`);
    }
  }
  return pairs.join('&');
}

/** Joins a base URL (with or without a path prefix or trailing slash), a path and a query. */
export function buildUrl(baseUrl: string, path: string, params?: QueryParams): string {
  const query = serializeQuery(params);
  const base = baseUrl.replace(/\/+$/, '');
  return query === '' ? `${base}${path}` : `${base}${path}?${query}`;
}
