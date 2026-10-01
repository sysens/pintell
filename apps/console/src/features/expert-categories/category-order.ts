import type { ExpertCategory } from '@pintell/contracts';

export interface PositionChange {
  id: string;
  position: number;
}

export type MoveDirection = 'up' | 'down';

/** Gap left between renumbered positions, so a later insert rarely forces another renumbering. */
const STEP = 10;

/** Display order: by position, then by name so equal positions still read stably. */
export function sortCategories(items: readonly ExpertCategory[]): ExpertCategory[] {
  return [...items].sort(
    (left, right) => left.position - right.position || left.name.localeCompare(right.name),
  );
}

/** The position a new category gets: after the last one. */
export function nextPosition(items: readonly ExpertCategory[]): number {
  return items.reduce((max, item) => Math.max(max, item.position + STEP), 0);
}

/**
 * The position changes that move one category a step. Distinct neighbours swap positions
 * (two updates). Equal positions (every category created with the default 0) cannot be
 * swapped, so the list is renumbered in steps and only the rows whose position changes
 * are sent.
 */
export function planMove(
  sorted: readonly ExpertCategory[],
  id: string,
  direction: MoveDirection,
): PositionChange[] {
  const index = sorted.findIndex((item) => item.id === id);
  const target = direction === 'up' ? index - 1 : index + 1;
  const current = sorted[index];
  const neighbour = sorted[target];
  if (current === undefined || neighbour === undefined) {
    return [];
  }
  if (current.position !== neighbour.position) {
    return [
      { id: current.id, position: neighbour.position },
      { id: neighbour.id, position: current.position },
    ];
  }
  const reordered = [...sorted];
  reordered[index] = neighbour;
  reordered[target] = current;
  return reordered.flatMap((item, order) =>
    item.position === order * STEP ? [] : [{ id: item.id, position: order * STEP }],
  );
}
