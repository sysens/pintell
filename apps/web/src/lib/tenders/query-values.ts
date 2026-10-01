import type { z } from 'zod';

/** Next.js `searchParams`: one string per key, or an array when the key repeats. */
export type SearchParamsInput = Readonly<Record<string, string | string[] | undefined>>;

const MAX_LIST_VALUES = 50;

function values(raw: string | string[] | undefined): string[] {
  if (raw === undefined) {
    return [];
  }
  return Array.isArray(raw) ? raw : [raw];
}

/** Valid, distinct values of a repeated parameter; invalid ones are dropped, not fatal. */
export function listParam<T>(raw: string | string[] | undefined, schema: z.ZodType<T>): T[] {
  const parsed: T[] = [];
  for (const value of values(raw)) {
    const result = schema.safeParse(value);
    if (result.success && !parsed.includes(result.data)) {
      parsed.push(result.data);
    }
  }
  return parsed.slice(0, MAX_LIST_VALUES);
}

/** The first value of a parameter when it is valid. */
export function singleParam<T>(
  raw: string | string[] | undefined,
  schema: z.ZodType<T>,
): T | undefined {
  const first = values(raw)[0];
  if (first === undefined) {
    return undefined;
  }
  const result = schema.safeParse(first);
  return result.success ? result.data : undefined;
}

/** A reversed range keeps its start: the end bound is the one dropped. */
export function orderedBound<T extends string | number>(
  from: T | undefined,
  to: T | undefined,
): T | undefined {
  return from !== undefined && to !== undefined && to < from ? undefined : to;
}
