/**
 * Case folding with an offset map back to the unfolded text.
 *
 * Quotes are matched case-insensitively because a TOR prints a heading in
 * capitals and repeats it in sentence case. Folding can change a string's
 * length (`ß` → `ss`, `İ` → `i̇`), so an index found in folded text is not an
 * index into the text the reader sees; the legacy viewer used one as the other
 * and drifted after the first such character. Here every folded position maps
 * back to the original one.
 *
 * Each code point is folded on its own (upper, then lower), which approximates
 * Unicode full case folding without the context rules of `toLowerCase` on a
 * whole string — a final sigma must fold the same wherever a quote happens to
 * end.
 */

/** Printable ASCII and ordinary whitespace: the fast path, where folding is `toLowerCase`. */
const ASCII_ONLY = /^[\t\n\r\x20-\x7E]*$/;

const folded = new Map<string, string>();

function foldCodePoint(char: string): string {
  let result = folded.get(char);
  if (result === undefined) {
    result = char.toUpperCase().toLowerCase();
    folded.set(char, result);
  }
  return result;
}

/** Case-folds `text` for comparison. Never use the result for display. */
export function foldCase(text: string): string {
  if (ASCII_ONLY.test(text)) {
    return text.toLowerCase();
  }
  let result = '';
  for (const char of text) {
    result += foldCodePoint(char);
  }
  return result;
}

export interface FoldedText {
  /** The text as given. */
  readonly original: string;
  /** `foldCase(original)`. */
  readonly folded: string;
  /** For each folded index (and one past the end), the original index it came from. */
  readonly origins: Uint32Array;
}

export function foldWithOffsets(original: string): FoldedText {
  if (ASCII_ONLY.test(original)) {
    const origins = new Uint32Array(original.length + 1);
    for (let index = 0; index <= original.length; index += 1) {
      origins[index] = index;
    }
    return { original, folded: original.toLowerCase(), origins };
  }
  const parts: string[] = [];
  const map: number[] = [];
  let position = 0;
  for (const char of original) {
    const piece = foldCodePoint(char);
    parts.push(piece);
    // One entry per UTF-16 unit of the folded piece, all pointing at its source.
    for (let remaining = piece.length; remaining > 0; remaining -= 1) {
      map.push(position);
    }
    position += char.length;
  }
  map.push(original.length);
  return { original, folded: parts.join(''), origins: Uint32Array.from(map) };
}

/** Maps a half-open range in folded text back onto the original text. */
export function originalRange(text: FoldedText, start: number, end: number): [number, number] {
  const from = text.origins[start] ?? text.original.length;
  // The end maps through the last folded unit inside the range, so a match
  // ending on the first half of `ss` (from `ß`) still covers the whole `ß`.
  const lastUnit = end > start ? text.origins[end - 1] : undefined;
  if (lastUnit === undefined) {
    return [from, from];
  }
  const lastChar = text.original.codePointAt(lastUnit) ?? 0;
  return [from, lastUnit + (lastChar > 0xffff ? 2 : 1)];
}
