import { z } from 'zod';

/**
 * Field builders for environment variables. Every env value is a string (or
 * absent); these turn one into the typed value the app needs, with messages
 * that never repeat the value itself.
 */

/** `true/false`, `1/0`, `yes/no`, `on/off` (any case); absent means `fallback`. */
export function envBoolean(fallback: boolean) {
  return z
    .stringbool({ error: 'must be a boolean (true/false, 1/0, yes/no, on/off)' })
    .default(fallback);
}

/** An integer within bounds. */
export function envInt(min: number, max: number) {
  return z
    .string()
    .regex(/^-?\d+$/, 'must be an integer')
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));
}

/** A decimal number within bounds (sample rates, thresholds). */
export function envNumber(min: number, max: number) {
  return z
    .string()
    .regex(/^-?\d+(\.\d+)?$/, 'must be a number')
    .transform(Number)
    .pipe(z.number().min(min).max(max));
}

/** A URL whose scheme is one of `protocols` (without the colon). */
export function envUrl(protocols: readonly string[]) {
  const pattern = new RegExp(`^(${protocols.join('|')})$`);
  return z.url({ protocol: pattern, error: `must be a ${protocols.join('/')} URL` });
}

/** `scheme://host[:port]` with no path, query or fragment, as browsers send in `Origin`. */
export const originSchema = envUrl(['http', 'https']).refine((value) => {
  const url = new URL(value);
  return url.pathname === '/' && url.search === '' && url.hash === '' && !value.endsWith('/');
}, 'must be an origin (scheme://host[:port]) without a path or trailing slash');

/** A comma-separated list; blank items are dropped. */
export function envList<Output>(item: z.ZodType<Output, string>, options: { min?: number } = {}) {
  return z
    .string()
    .transform((value) =>
      value
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part !== ''),
    )
    .pipe(z.array(item).min(options.min ?? 0));
}

/** An e-mail address, lower-cased so comparisons with identity-provider data are exact. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
