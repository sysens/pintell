import { z } from 'zod';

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

/**
 * A keyword parameter (`source`, `stage`, `sort`) whatever its letter case: a
 * hand-typed `source=EBRD` means the bank, not "every bank".
 */
export function keyword<T>(schema: z.ZodType<T>): z.ZodType<T> {
  return z.preprocess(
    (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
    schema,
  );
}

/**
 * A yes/no parameter. `true`/`false` is what the list writes; `on` is what a
 * checkbox submits when the form posts without script, and `1`/`0` what people type.
 */
export const flagSchema = keyword(
  z
    .enum(['true', 'on', '1', 'false', 'off', '0'])
    .transform((flag) => flag === 'true' || flag === 'on' || flag === '1'),
);

/**
 * A range in order. A reversed one is read the other way round rather than
 * cut to its start: "from January to December last year" asked backwards
 * still means those eleven months, not "from January on".
 */
export function orderedRange<T extends string | number>(
  from: T | undefined,
  to: T | undefined,
): [T | undefined, T | undefined] {
  return from !== undefined && to !== undefined && to < from ? [to, from] : [from, to];
}

/**
 * Reads `searchParams` and remembers which parameters carried a value that
 * was not understood, so the page can say so instead of quietly showing more
 * than was asked for (`category=works` listed every category).
 */
export class ParamReader {
  readonly #ignored = new Set<string>();

  constructor(private readonly params: SearchParamsInput) {}

  /** The first value of `name` when it is valid. */
  single<T>(name: string, schema: z.ZodType<T>): T | undefined {
    const first = values(this.params[name])[0];
    const value = singleParam(this.params[name], schema);
    if (value === undefined && first !== undefined && first.trim() !== '') {
      this.#ignored.add(name);
    }
    return value;
  }

  /** The valid, distinct values of `name`. */
  list<T>(name: string, schema: z.ZodType<T>): T[] {
    const given = values(this.params[name]).filter((value) => value.trim() !== '');
    if (given.some((value) => !schema.safeParse(value).success)) {
      this.#ignored.add(name);
    }
    return listParam(this.params[name], schema);
  }

  /** The names of the parameters that carried a value that was dropped, in URL order. */
  get ignored(): string[] {
    return Object.keys(this.params).filter((name) => this.#ignored.has(name));
  }
}
