import type { z } from 'zod';

/**
 * Identifies this client honestly to every upstream. The worker overrides it
 * with a contact URL from its environment; the package never reads env itself.
 */
export const DEFAULT_USER_AGENT = 'Pintell/1.0 (procurement open-data client)';

const MIB = 1024 * 1024;

/** Response caps: generous multiples of the largest page each upstream actually serves. */
export const RESPONSE_CAPS = {
  /** A 100-row procnotices page with full notice bodies is a few MB. */
  worldbankJson: 32 * MIB,
  /** The ECEPP listing is one ~4 MB page holding every notice in every state. */
  ebrdListing: 24 * MIB,
  /** AIIB's complete procurement register, gzip-compressed by its CDN. */
  aiibListing: 4 * MIB,
  /** An OA Framework page is ~60 kB of layout tables. */
  adbPage: 8 * MIB,
  htmlPage: 4 * MIB,
  /** A file attached to a notice; the document pipeline's own ceiling is 60 MB. */
  document: 60 * MIB,
  /**
   * An archive in a section whose documents compliance reads (an ECEPP tender's
   * Requirements, often split into `…_part1.zip`, `…_part2.zip`): opened on the host and
   * only its documents kept, each under the 60 MB ceiling.
   */
  archive: 300 * MIB,
  /** ADB's per-country IATI activity file; the largest (India) is ~27 MB. */
  iatiFile: 64 * MIB,
  /** A bank's logo: the three measured 1–25 kB. */
  logo: MIB / 2,
} as const;

/**
 * Merges `overrides` over `defaults` and validates the result, so a bad value
 * from the worker's environment fails at start-up with the field named, not
 * mid-run as a strange upstream error.
 */
export function resolveConfig<Config extends object>(
  schema: z.ZodType<Config>,
  defaults: Config,
  overrides: Partial<Config>,
): Config {
  return schema.parse({ ...defaults, ...overrides });
}
