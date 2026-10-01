/**
 * A tender reference as the borrower prints it — `TRIP-CS-01`, `UZ-MOF-42`:
 * two or more hyphen-joined runs of letters and digits, at least one digit
 * among them, which is what separates a reference from a hyphenated phrase
 * like `pre-qualification` (legacy `_REFERENCE_RE`).
 *
 * Neither arm finds one on its own. The dense arm has no neighbourhood for an
 * identifier, and the `english` text configuration splits the code on its
 * hyphens and stems the pieces, so `TRIP-CS-01` matches every notice that says
 * "trip". A literal match on the columns that carry a reference is the only
 * thing that answers the question the reader asked.
 */
export const REFERENCE_PATTERN = /\b(?=[\w-]*\d)[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+\b/g;

/** Codes probed per query; a question naming more than three is not naming one tender. */
export const MAX_REFERENCE_CODES = 3;

/**
 * Notices one probe may return. A code identifies one tender (or its lots); a
 * probe matching dozens matched something else and must not flood the fused
 * list.
 */
export const REFERENCE_LIMIT = 5;

/** The distinct reference-shaped codes in a query, first ones first. */
export function referenceCodes(query: string): string[] {
  const codes: string[] = [];
  const seen = new Set<string>();
  for (const match of query.matchAll(REFERENCE_PATTERN)) {
    const code = match[0];
    const key = code.toUpperCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    codes.push(code);
    if (codes.length >= MAX_REFERENCE_CODES) {
      break;
    }
  }
  return codes;
}

/**
 * A code as an ILIKE substring pattern. The pattern above admits no wildcard
 * characters, but the escape keeps that a property of this function rather
 * than of a regular expression three screens away.
 */
export function containsPattern(code: string): string {
  return `%${code.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
