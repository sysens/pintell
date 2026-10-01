import type { ExpertCategory } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { nextPosition, planMove, sortCategories } from './category-order';

function category(id: string, name: string, position: number): ExpertCategory {
  return {
    id,
    name,
    position,
    isActive: true,
    expertCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('category order', () => {
  it('sorts by position, then by name', () => {
    const sorted = sortCategories([
      category('c', 'Water', 10),
      category('b', 'Energy', 10),
      category('a', 'Transport', 0),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(nextPosition(sorted)).toBe(20);
    expect(nextPosition([])).toBe(0);
  });

  it('swaps positions with a neighbour that has a different one', () => {
    const sorted = [category('a', 'A', 0), category('b', 'B', 10), category('c', 'C', 20)];
    expect(planMove(sorted, 'b', 'up')).toEqual([
      { id: 'b', position: 0 },
      { id: 'a', position: 10 },
    ]);
    expect(planMove(sorted, 'c', 'down')).toEqual([]);
    expect(planMove(sorted, 'a', 'up')).toEqual([]);
  });

  it('renumbers when neighbours share a position, sending only the rows that change', () => {
    const sorted = [category('a', 'A', 0), category('b', 'B', 0), category('c', 'C', 0)];
    expect(planMove(sorted, 'c', 'up')).toEqual([
      { id: 'c', position: 10 },
      { id: 'b', position: 20 },
    ]);
  });
});
