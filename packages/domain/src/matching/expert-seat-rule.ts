/**
 * How a seat rule is written: a pattern over a position title, and the seat
 * (`expert_categories.slug`) a matching title is filed under.
 */

const WORD = String.raw`[\p{L}\p{N}_]`;
const BOUNDARY = `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`;

/**
 * A pattern whose `\b` and `\w` know Cyrillic: in a JavaScript regular
 * expression both are ASCII-only even with the `u` flag, and the Russian half
 * of every rule would silently match nothing.
 */
export const rule = (source: string): RegExp =>
  new RegExp(
    source
      .replaceAll(String.raw`\b`, BOUNDARY)
      .replaceAll(String.raw`\W`, `(?!${WORD}).`)
      .replaceAll(String.raw`\w`, WORD),
    'iu',
  );

/** A title that names the resident engineer is that seat's, whatever works it then lists. */
export const NOT_RESIDENT = String.raw`^(?!.*resident\s+engineer)`;

export type SeatRule = readonly [slug: string, pattern: RegExp];
