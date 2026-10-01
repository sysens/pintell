import type { z } from 'zod';

import type { ParamCodec } from './params';

/**
 * Codecs for filters the flat `params` spec cannot express: several values of one filter
 * (`status=failed,pending`) and values checked by a contract schema (ids, notice ids,
 * keys). A list lives in one comma-separated parameter, so `readParams`/`writeParams` and
 * the "a filter change returns to page 1" rule apply to it unchanged. Every value the
 * contracts accept here is comma-free (ids, slugs, notice ids, enum values).
 */

const SEPARATOR = ',';

/** The API caps list filters at 50 values (`queryListSchema`). */
const MAX_ITEMS = 50;

/** A multi-value filter: `parse` keeps the canonical string, `split` hands out typed values. */
export interface ListCodec<V extends string> extends ParamCodec<string> {
  /** The typed values of a parsed parameter; empty when the parameter is absent. */
  split(value: string | undefined): V[];
}

function listCodec<V extends string>(accept: (item: string) => V | undefined): ListCodec<V> {
  const items = (raw: string): V[] => {
    const seen = new Set<V>();
    for (const part of raw.split(SEPARATOR)) {
      const value = accept(part.trim());
      if (value !== undefined) {
        seen.add(value);
      }
    }
    return [...seen].slice(0, MAX_ITEMS);
  };
  return {
    parse: (raw) => {
      const values = items(raw);
      return values.length === 0 ? undefined : values.join(SEPARATOR);
    },
    split: (value) => (value === undefined ? [] : items(value)),
  };
}

/** Several values of one enum; unknown values are dropped, duplicates kept once. */
export function enumListParam<const V extends string>(values: readonly V[]): ListCodec<V> {
  return listCodec((item) => values.find((value) => value === item));
}

/** Several values each checked by a contract schema (`idSchema`, `slugSchema`, …). */
export function schemaListParam(schema: z.ZodType<string>): ListCodec<string> {
  return listCodec((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? parsed.data : undefined;
  });
}

/** One value checked by a contract schema (`noticeIdSchema`, `isoDateSchema`, …). */
export function schemaParam(schema: z.ZodType<string>): ParamCodec<string> {
  return {
    parse: (raw) => {
      const parsed = schema.safeParse(raw.trim());
      return parsed.success ? parsed.data : undefined;
    },
  };
}

/** The parameter value for a selection: undefined (the parameter is removed) when empty. */
export function joinList(values: readonly string[]): string | undefined {
  return values.length === 0 ? undefined : values.join(SEPARATOR);
}
