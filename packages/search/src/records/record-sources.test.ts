import { OPPORTUNITY_NOTICE_TYPES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { flat, mockDb } from '../__fixtures__/sql.js';
import {
  currentNoticeQuery,
  formatDeadlineUtc,
  noticeCountries,
  openTendersQuery,
  RecordSources,
} from './record-sources.js';

const NOW = new Date('2026-09-24T09:00:00Z');

describe('openTendersQuery', () => {
  const query = openTendersQuery(mockDb, {
    now: NOW,
    countries: ['Uzbekistan', 'Kyrgyz Republic'],
    category: 'consulting',
    limit: 8,
  }).toSQL();
  const sql = flat(query.sql);

  it('uses the public feed’s predicates: an opportunity, not yet closed, already published', () => {
    const types = OPPORTUNITY_NOTICE_TYPES.map((type) => `'${type}'`).join(', ');
    expect(sql).toContain(`"notices"."notice_type" in (${types})`);
    expect(sql).toContain('"notices"."deadline_at" >= $1');
    expect(sql).toContain('("notices"."notice_date" is null or "notices"."notice_date" <= $2)');
    expect(query.params.slice(0, 2)).toEqual([NOW.toISOString(), '2026-09-24']);
  });

  it('counts the whole region by either country column and filters the category', () => {
    expect(sql).toContain('("notices"."country" in ($3, $4) or "notices"."countries" && $5)');
    expect(sql).toContain('"notices"."category" = $6');
  });

  it('takes the total before the LIMIT and lists the soonest closing', () => {
    expect(sql).toContain('count(*) over ()');
    expect(sql).toMatch(/order by "notices"\."deadline_at" asc, "notices"\."id" asc limit \$\d+$/);
  });

  it('drops the region filter when the deployment counts every country', () => {
    const everywhere = flat(
      openTendersQuery(mockDb, { now: NOW, countries: null, limit: 8 }).toSQL().sql,
    );
    expect(everywhere).not.toContain('"notices"."countries" &&');
  });
});

describe('RecordSources', () => {
  it('refuses an unknown country group instead of reporting zero open tenders', () => {
    expect(() => new RecordSources(mockDb, { countryGroup: 'atlantis' })).toThrow(RangeError);
  });

  it('accepts the default group and "every country"', () => {
    expect(() => new RecordSources(mockDb)).not.toThrow();
    expect(() => new RecordSources(mockDb, { countryGroup: null })).not.toThrow();
  });
});

describe('formatDeadlineUtc', () => {
  it('states the instant with its zone and no locale', () => {
    expect(formatDeadlineUtc(new Date('2026-10-01T14:00:00Z'))).toBe('2026-10-01 14:00 UTC');
  });
});

describe('noticeCountries', () => {
  it('names the primary country first and every other the notice covers, each once', () => {
    expect(noticeCountries('Azerbaijan', ['Azerbaijan', 'Kazakhstan', 'Uzbekistan'])).toEqual([
      'Azerbaijan',
      'Kazakhstan',
      'Uzbekistan',
    ]);
    expect(noticeCountries(null, ['Kazakhstan'])).toEqual(['Kazakhstan']);
    expect(noticeCountries(null, [])).toEqual([]);
  });
});

describe('currentNoticeQuery', () => {
  it('reads the countries and the stored opportunity form beside the deadline', () => {
    const sql = flat(currentNoticeQuery(mockDb, 'ADB-CSRN-120809').toSQL().sql);
    expect(sql).toContain('"country", "countries", "opportunity"');
  });
});
