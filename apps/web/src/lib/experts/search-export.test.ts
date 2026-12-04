import {
  EVIDENCE_REQUIREMENTS,
  type ExpertSearchPosition,
  MATCH_FACTORS,
  MATCH_OUTCOMES,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { POSITION } from '@/components/experts/search/testing/position-fixtures';

import {
  CANDIDATE_COLUMNS,
  type ExportLabels,
  exportFilename,
  POSITION_COLUMNS,
  searchSheets,
} from './search-export';

const named = <const Keys extends readonly string[]>(keys: Keys) =>
  Object.fromEntries(keys.map((key) => [key, key])) as Record<Keys[number], string>;

const LABELS: ExportLabels = {
  positionsSheet: 'Positions',
  candidatesSheet: 'Experts',
  column: named([...POSITION_COLUMNS, ...CANDIDATE_COLUMNS]),
  factor: named(MATCH_FACTORS),
  requirement: named(EVIDENCE_REQUIREMENTS),
  outcome: named(MATCH_OUTCOMES),
  yes: 'Yes',
  no: 'No',
};

const CHECKED: ExpertSearchPosition = {
  ...POSITION,
  matches: POSITION.matches.map((match) => ({
    ...match,
    evidence: {
      score: 80,
      model: 'claude-sonnet-5-5',
      checkedAt: '2026-12-04T00:00:00.000Z',
      items: [
        {
          requirement: 'role',
          outcome: 'met',
          quote: 'Team Leader, road supervision',
          reason: 'Led a road supervision team.',
        },
      ],
    },
  })),
};

describe('searchSheets', () => {
  const [positions, candidates] = searchSheets({ positions: [CHECKED] }, LABELS, 'en');

  it('lists each position with what the document asks of it', () => {
    expect(positions?.name).toBe('Positions');
    expect(positions?.rows[0]).toEqual([...POSITION_COLUMNS]);
    const row = positions?.rows[1] ?? [];
    const cell = (column: (typeof POSITION_COLUMNS)[number]) =>
      row[POSITION_COLUMNS.indexOf(column)];
    expect(cell('code')).toBe('K-1');
    expect(cell('keyExpert')).toBe('Yes');
    expect(cell('generalYears')).toBe(15);
    expect(cell('seat')).toBe('Team Leader / Project Manager');
    expect(cell('quote')).toBe(POSITION.evidenceQuote);
  });

  it('gives one row per suggested expert, with every factor and what the AI quoted', () => {
    const header = candidates?.rows[0] ?? [];
    const row = candidates?.rows[1] ?? [];
    const cell = (column: string) => row[header.indexOf(column)];
    expect(candidates?.rows).toHaveLength(1 + CHECKED.matches.length);
    expect(cell('rank')).toBe(1);
    expect(cell('expert')).toBe('Dilnoza Rahimova');
    expect(cell('linkedin')).toBe('https://www.linkedin.com/in/dilnoza');
    expect(cell('fit')).toBe(100);
    expect(cell('coverage')).toBe(60);
    expect(cell('ai')).toBe(80);
    expect(cell('specific')).toBe('partial (7 / 10)');
    expect(cell('title')).toBe('met — Team Leader, road supervision');
    expect(cell('role')).toBe(
      'met — "Team Leader, road supervision". Led a road supervision team.',
    );
    // A factor the position does not ask, or a requirement the AI did not read, stays empty.
    expect(cell('region')).toBeNull();
    expect(cell('education')).toBe('unknown');
    expect(cell('qualifications')).toBeNull();
  });
});

describe('exportFilename', () => {
  it('keeps the title and drops what a file system refuses', () => {
    expect(exportFilename('TOR: Lot 1/2 "Roads"')).toBe('TOR Lot 1 2 Roads.xlsx');
    expect(exportFilename('  ')).toBe('experts.xlsx');
  });
});
