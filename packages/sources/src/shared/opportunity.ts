import type { Sector } from '@pintell/contracts';

import type { SourceOpportunity } from '../types.js';
import { collapseWhitespace } from './text.js';

/** A notice open for submissions whose source states none of the structured facts. */
export const PLAIN_OPPORTUNITY: SourceOpportunity = {
  kind: 'current',
  sectorLabels: [],
  sectors: [],
  budgetType: null,
  details: null,
};

/** The comparison form of a bank's sector label: case and spacing never decide a match. */
export function sectorLabelKey(label: string): string {
  return collapseWhitespace(label).toLowerCase();
}

/**
 * Pintell sector keys for a bank's labels, through the adapter's own table
 * (keyed by `sectorLabelKey`). One label may map to several keys ("Health and
 * social protection"); a label the table does not know adds none, so a new
 * bank label shows up unmapped instead of misfiled.
 */
export function mapSectors(
  labels: readonly string[],
  table: ReadonlyMap<string, readonly Sector[]>,
): Sector[] {
  const keys = new Set<Sector>();
  for (const label of labels) {
    for (const key of table.get(sectorLabelKey(label)) ?? []) {
      keys.add(key);
    }
  }
  return [...keys];
}
