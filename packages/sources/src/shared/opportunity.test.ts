import { describe, expect, it } from 'vitest';

import { ADB_SECTOR_TABLE } from '../adb/sectors.js';
import { mapSectors, sectorLabelKey } from './opportunity.js';

describe('mapSectors', () => {
  it('maps a bank label to every key it pairs, whatever its case and spacing', () => {
    expect(mapSectors(['health  and SOCIAL protection'], ADB_SECTOR_TABLE)).toEqual([
      'health',
      'social_protection',
    ]);
  });

  it('adds each key once and leaves an unknown or uncategorised label unmapped', () => {
    expect(
      mapSectors(
        [
          'Transport',
          'Transport, and information and communication technology',
          'Uncategorized',
          'Space',
        ],
        ADB_SECTOR_TABLE,
      ),
    ).toEqual(['transport', 'ict']);
  });

  it('compares labels in one folded form', () => {
    expect(sectorLabelKey('  Water and other  Municipal ')).toBe('water and other municipal');
  });
});
