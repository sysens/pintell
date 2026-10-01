/**
 * Which retrieved passages are worth a slot in the context window. Retrieval
 * answers "the closest N"; on this corpus the closest N held the same template
 * paragraph three times and one talkative notice four times. Nothing here
 * re-ranks — the order is retrieval's — only what repeats is dropped, and a
 * thin result is shown thin rather than padded with a discarded passage.
 */

/** How much wider retrieval is asked than the model will be shown. */
export const SELECTION_OVERFETCH = 2;

/**
 * Passages one notice may contribute to an unscoped answer. Measured: on an IT
 * turnover question the top sixteen came from thirteen notices, one holding
 * three slots. Not applied when the question is scoped to one tender — there
 * the cap would cap the answer itself.
 */
export const MAX_PER_NOTICE = 3;

/** Word overlap above which two passages are the same passage (copied template text). */
export const DUPLICATE_OVERLAP = 0.9;

/**
 * Distinct words a passage needs before it can be called a copy: "Lot 1: USD
 * 250,000." and "Lot 2: USD 900,000." share every word they have, and the
 * figures that tell them apart are what the comparison drops.
 */
export const MIN_WORDS_FOR_DUPLICATE = 8;

/** Letters only, three or more: digits are where two copies of a template differ. */
const WORD = /\p{L}{3,}/gu;

export function retrievalLimit(limit: number): number {
  return limit * SELECTION_OVERFETCH;
}

export function passageWords(text: string): Set<string> {
  return new Set(text.toLowerCase().match(WORD) ?? []);
}

/** Jaccard similarity; symmetric, so a short passage is not a "copy" of a long one containing it. */
export function wordOverlap(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  if (left.size === 0 || right.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const word of left) {
    if (right.has(word)) {
      shared += 1;
    }
  }
  return shared / (left.size + right.size - shared);
}

export interface SelectablePassage {
  noticeId: string | null;
  content: string;
}

export function selectPassages<T extends SelectablePassage>(
  candidates: readonly T[],
  options: { limit: number; scopedToNotice: boolean },
): T[] {
  const kept: T[] = [];
  const keptWords: Set<string>[] = [];
  const perNotice = new Map<string, number>();
  for (const candidate of candidates) {
    if (kept.length >= options.limit) {
      break;
    }
    const notice = candidate.noticeId;
    if (
      !options.scopedToNotice &&
      notice !== null &&
      (perNotice.get(notice) ?? 0) >= MAX_PER_NOTICE
    ) {
      continue;
    }
    const words = passageWords(candidate.content);
    if (
      words.size >= MIN_WORDS_FOR_DUPLICATE &&
      keptWords.some((seen) => wordOverlap(words, seen) >= DUPLICATE_OVERLAP)
    ) {
      continue;
    }
    kept.push(candidate);
    keptWords.push(words);
    if (notice !== null) {
      perNotice.set(notice, (perNotice.get(notice) ?? 0) + 1);
    }
  }
  return kept;
}
