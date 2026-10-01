export type PageWindowItem = number | 'gap';

/**
 * The compact page list shown under result lists: `1 … 4 5 [6] 7 8 … 42`.
 *
 * Ported from the legacy Pagination. The first and last pages are always
 * present, `siblings` pages stand on each side of the current one, and every
 * skipped run of pages collapses into a single `'gap'`. An out-of-range `page`
 * is clamped into `1..totalPages`; fewer than one page yields an empty list.
 */
export function pageWindow(page: number, totalPages: number, siblings = 2): PageWindowItem[] {
  const last = Math.floor(totalPages);
  if (last < 1) {
    return [];
  }
  const current = Math.min(Math.max(Math.floor(page), 1), last);

  const pages = new Set<number>([1, last, current]);
  for (let offset = 1; offset <= siblings; offset += 1) {
    if (current - offset > 0) {
      pages.add(current - offset);
    }
    if (current + offset <= last) {
      pages.add(current + offset);
    }
  }

  const result: PageWindowItem[] = [];
  let previous = 0;
  for (const value of [...pages].sort((a, b) => a - b)) {
    if (previous > 0 && value - previous > 1) {
      result.push('gap');
    }
    result.push(value);
    previous = value;
  }
  return result;
}
