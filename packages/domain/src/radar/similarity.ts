/** 1 − edit distance / longer length: 1 for equal strings, 0 for nothing in common. */
export function editSimilarity(left: string, right: string): number {
  if (left === right) {
    return 1;
  }
  if (left.length === 0 || right.length === 0) {
    return 0;
  }
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      current[column] = Math.min(
        (previous[column] ?? 0) + 1,
        (current[column - 1] ?? 0) + 1,
        (previous[column - 1] ?? 0) + cost,
      );
    }
    previous = current;
  }
  return 1 - (previous[right.length] ?? 0) / Math.max(left.length, right.length);
}

const STOP_WORDS = new Set([
  'the', 'of', 'and', 'for', 'in', 'to', 'a', 'on', 'at', 'by', 'with', 'no', 'lot', 'contract',
  'package', 'ref', 'de', 'la', 'le', 'des', 'du', 'et', 'pour', 'en', 'y', 'del', 'el', 'los',
  'las', 'para', 'и', 'в', 'на', 'по', 'для',
]); // prettier-ignore

/** Lower-case content words of a title, method codes and numbers left out. */
export function titleWords(title: string | null | undefined): string[] {
  return (title ?? '')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/** Dice overlap of two titles' word sets, 0 to 1. */
export function titleSimilarity(
  left: string | null | undefined,
  right: string | null | undefined,
): number {
  const [a, b] = [new Set(titleWords(left)), new Set(titleWords(right))];
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const word of a) {
    shared += b.has(word) ? 1 : 0;
  }
  return (2 * shared) / (a.size + b.size);
}
