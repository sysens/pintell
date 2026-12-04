import { describe, expect, it } from 'vitest';

import { awardListQuerySchema } from '../tenders/awards.js';
import {
  MAX_SCREENED_NAMES,
  nameScreeningInputSchema,
  nameScreeningSchema,
} from './name-screening.js';

describe('nameScreeningInputSchema', () => {
  it('accepts firm names as they are printed, in any script, trimmed', () => {
    const parsed = nameScreeningInputSchema.parse({
      names: [
        '  Cosmos Yatırım Holding A.Ş. ',
        'ООО «Навои Мухандислик»',
        'Oʻzbekiston Temir Yoʻllari',
        'China Road & Bridge Corp. (CRBC)',
        'Hebei No. 3 / Group-1',
      ],
    });
    expect(parsed.names[0]).toBe('Cosmos Yatırım Holding A.Ş.');
    expect(parsed.names).toHaveLength(5);
  });

  it('refuses markup, control characters, empty or overlong names and too many names', () => {
    const bad = ['<script>', 'Firm\u0000Name', 'A', ' ', 'x'.repeat(201), 'Firm; DROP'];
    for (const name of bad) {
      expect(nameScreeningInputSchema.safeParse({ names: [name] }).success).toBe(false);
    }
    expect(nameScreeningInputSchema.safeParse({ names: [] }).success).toBe(false);
    const many = Array.from({ length: MAX_SCREENED_NAMES + 1 }, (_, index) => `Firm ${index}`);
    expect(nameScreeningInputSchema.safeParse({ names: many }).success).toBe(false);
  });
});

describe('nameScreeningSchema', () => {
  it('carries a stale list as not checked, with only the list reasons', () => {
    expect(
      nameScreeningSchema.parse({
        state: 'not_checked',
        reason: 'stale_sanctions_list',
        checkedAt: '2026-11-01T00:00:00.000Z',
      }).state,
    ).toBe('not_checked');
    expect(
      nameScreeningSchema.safeParse({ state: 'not_checked', reason: 'no_award', checkedAt: null })
        .success,
    ).toBe(false);
  });
});

describe('awardListQuerySchema', () => {
  it('filters by project id', () => {
    expect(awardListQuerySchema.parse({ projectId: 'P162263' }).projectId).toBe('P162263');
    expect(awardListQuerySchema.safeParse({ projectId: '../x' }).success).toBe(false);
  });
});
