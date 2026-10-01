import { foldAccents } from './text.js';

/**
 * A conservative grouping key for award winners.
 *
 * There is no company table upstream: the only identity a winner has is the
 * name printed in the award notice. The key folds what is typography rather
 * than identity — case, accents, whitespace, quotes and punctuation — so
 * "PEARL CONSTRUCTION LTD" and "Pearl Construction Ltd." roll up together.
 *
 * Legal suffixes are kept on purpose: "Pearl Construction Ltd." stays distinct
 * from "Pearl Construction". Dropping suffixes, or fuzzy matching, would
 * silently merge genuinely different firms — a local LLC and the foreign
 * parent's branch often share every word but the suffix — and a merged roster
 * states something no notice says. Two rows that are really one firm is the
 * visible, correctable error; one row that is really two is invisible.
 */
export function companyNameKey(name: string): string {
  return (
    foldAccents(name.normalize('NFKC'))
      // Dots and apostrophes inside abbreviations are deleted, not spaced, so
      // "L.L.C." and "LLC" or "O'Neil" and "ONeil" agree.
      .replace(/[.'‘’`ʼ]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
  );
}

/**
 * The key as a URL slug for the company roster (`pearl-construction-ltd`):
 * lowercase letters and digits of any script joined by hyphens, or null when
 * nothing of the name survives the fold.
 */
export function companySlug(name: string): string | null {
  const slug = companyNameKey(name)
    .replace(/[^\p{Ll}\p{Lo}\p{N} ]/gu, '')
    .trim()
    .replace(/ +/g, '-');
  return slug === '' ? null : slug;
}
