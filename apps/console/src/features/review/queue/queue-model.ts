import type { ConsoleRequirement, ConsoleRequirementListResponse } from '@pintell/contracts';

/**
 * Pure helpers of the review queue: display order, selection and the optimistic edits of
 * the cached page. Kept apart from React so the rules are easy to read and to test.
 */

/** Lowest confidence first, the rows most likely to be wrong; ties keep the API's order. */
export function byConfidence(rows: readonly ConsoleRequirement[]): ConsoleRequirement[] {
  return [...rows].sort((a, b) => a.confidence - b.confidence);
}

/** The selected row: the chosen one while it is listed, else the first (-1 when empty). */
export function selectedIndex(rows: readonly { id: string }[], chosenId: string | null): number {
  if (rows.length === 0) {
    return -1;
  }
  const index = chosenId === null ? -1 : rows.findIndex((row) => row.id === chosenId);
  return index === -1 ? 0 : index;
}

/** The row `step` rows away from `index`, clamped to the list. */
export function stepFrom(
  rows: readonly { id: string }[],
  index: number,
  step: number,
): string | null {
  if (rows.length === 0) {
    return null;
  }
  const next = Math.min(rows.length - 1, Math.max(0, index + step));
  return rows[next]?.id ?? null;
}

/** The row to select once `id` leaves the list: the next one, else the previous one. */
export function successorOf(rows: readonly { id: string }[], id: string): string | null {
  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) {
    return null;
  }
  return rows[index + 1]?.id ?? rows[index - 1]?.id ?? null;
}

/** The page without one row (the decision is being sent). */
export function withoutRow(
  page: ConsoleRequirementListResponse,
  id: string,
): ConsoleRequirementListResponse {
  const items = page.items.filter((row) => row.id !== id);
  return items.length === page.items.length
    ? page
    : { ...page, items, total: Math.max(0, page.total - 1) };
}

/** The page with a row put back where it was (the decision failed). */
export function withRow(
  page: ConsoleRequirementListResponse,
  row: ConsoleRequirement,
  index: number,
): ConsoleRequirementListResponse {
  if (page.items.some((item) => item.id === row.id)) {
    return page;
  }
  const items = [...page.items];
  items.splice(Math.min(Math.max(index, 0), items.length), 0, row);
  return { ...page, items, total: page.total + 1 };
}
