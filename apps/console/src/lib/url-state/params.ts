import { MAX_PAGE } from '@pintell/contracts';

/**
 * Typed URL query parameters for list screens. The URL is the single source of truth for
 * filters and the page number, so a filtered view can be reloaded, shared and navigated
 * with Back. Values are validated on read: a hand-edited or stale URL degrades to the
 * unfiltered view instead of sending an invalid query to the API.
 */
export interface ParamCodec<T extends string | number> {
  /** The typed value, or undefined when the raw value is not acceptable. */
  parse(raw: string): T | undefined;
}

export type ParamSpec = Readonly<Record<string, ParamCodec<string> | ParamCodec<number>>>;

type ValueOf<C> = C extends ParamCodec<infer T> ? T : never;

/** Parsed values; a key is absent when the parameter is missing or invalid. */
export type ParamValues<S extends ParamSpec> = { -readonly [K in keyof S]?: ValueOf<S[K]> };

/** A patch: `undefined` removes the parameter. */
export type ParamPatch<S extends ParamSpec> = { [K in keyof S]?: ValueOf<S[K]> | undefined };

/** What `readParams` needs; satisfied by `URLSearchParams` and Next's read-only variant. */
export interface ParamSource {
  get(name: string): string | null;
}

export const PAGE_PARAM = 'page';

export function enumParam<const V extends string>(values: readonly V[]): ParamCodec<V> {
  return { parse: (raw) => values.find((value) => value === raw) };
}

/** Free text, trimmed, 1–200 characters (the API's search limit). */
export const textParam: ParamCodec<string> = {
  parse: (raw) => {
    const text = raw.trim();
    return text.length > 0 && text.length <= 200 ? text : undefined;
  },
};

export function intParam(min: number, max: number): ParamCodec<number> {
  return {
    parse: (raw) => {
      if (!/^\d+$/.test(raw)) {
        return undefined;
      }
      const value = Number(raw);
      return value >= min && value <= max ? value : undefined;
    },
  };
}

/** Page numbers stop at the API's depth cap. */
export const pageParam = intParam(1, MAX_PAGE);

export function readParams<S extends ParamSpec>(spec: S, source: ParamSource): ParamValues<S> {
  const values: Partial<Record<keyof S, string | number>> = {};
  for (const key of Object.keys(spec) as (keyof S & string)[]) {
    const raw = source.get(key);
    const value = raw === null ? undefined : spec[key]?.parse(raw);
    if (value !== undefined) {
      values[key] = value;
    }
  }
  return values as ParamValues<S>;
}

/**
 * The query string after applying `patch` to `current`. Parameters outside the spec are
 * kept. Changing any filter returns to the first page, because the old page number
 * belongs to a different result set.
 */
export function writeParams<S extends ParamSpec>(
  spec: S,
  current: string,
  patch: ParamPatch<S>,
): string {
  const next = new URLSearchParams(current);
  let filtersChanged = false;
  for (const key of Object.keys(patch) as (keyof S & string)[]) {
    if (!(key in spec)) {
      continue;
    }
    const value = patch[key];
    const before = next.get(key);
    const after = value === undefined || value === '' ? null : String(value);
    if (after === null) {
      next.delete(key);
    } else {
      next.set(key, after);
    }
    if (key !== PAGE_PARAM && before !== after) {
      filtersChanged = true;
    }
  }
  if (filtersChanged && !(PAGE_PARAM in patch)) {
    next.delete(PAGE_PARAM);
  }
  if (next.get(PAGE_PARAM) === '1') {
    next.delete(PAGE_PARAM);
  }
  next.sort();
  return next.toString();
}
