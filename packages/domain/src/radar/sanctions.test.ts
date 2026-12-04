import { describe, expect, it } from 'vitest';

import { sanction } from './__fixtures__/inputs.js';
import { sanctionsListState } from './sanction-radars.js';
import { listedFrom, matchParticipant, prepareRadarSanctions, screenable } from './sanctions.js';

const DATES = { on: null, today: '2026-12-01' };

/** CNN Caucasia LLC as the IDB file lists it: a Baku address, Georgian registration. */
const caucasia = sanction('CNN Caucasia LLC', {
  country: 'Azerbaijan',
  nationality: 'Georgia',
  from: '2025-01-02',
  until: '2026-12-09',
});

function sameCountry(country: string | null, entry = caucasia): boolean | null {
  const [match] = matchParticipant(
    { name: 'CNN Caucasia', country },
    prepareRadarSanctions([entry]),
    DATES,
  );
  return match?.sameCountry ?? null;
}

describe('matchParticipant country', () => {
  it('takes the registration country as the same country, not only the address', () => {
    expect(sameCountry('Georgia')).toBe(true);
    expect(sameCountry('Azerbaijan')).toBe(true);
  });

  it('calls a country the list names nowhere another country', () => {
    expect(sameCountry('Armenia')).toBe(false);
  });

  it('cannot tell when either side is silent', () => {
    expect(sameCountry(null)).toBeNull();
    expect(sameCountry('Georgia', { ...caucasia, country: null, nationality: null })).toBeNull();
  });
});

describe('matchParticipant names', () => {
  // On the World Bank's own list on 4 December 2026, debarred to 9 December 2026.
  const cosmos = sanction('COSMOS YATIRIM HOLDING A.S.', {
    source: 'worldbank',
    country: 'Turkiye',
    from: '2025-12-10',
    until: '2026-12-09',
  });

  it('calls the same core name under Turkish spellings a similar name, never a match', () => {
    const [match] = matchParticipant(
      { name: 'Cosmos Yatırım Holding Anonim Şirketi', country: 'Turkiye' },
      prepareRadarSanctions([cosmos]),
      DATES,
    );
    expect(match).toMatchObject({ score: 0.9 });
  });

  it('does not tie two firms that share only a short stem and a generic word', () => {
    const alpha = sanction('Alpha Engineering LLC');
    const matches = matchParticipant(
      { name: 'Alpha Consulting LLC', country: null },
      prepareRadarSanctions([alpha]),
      DATES,
    );
    expect(matches).toEqual([]);
  });

  it('reports the Bank’s own listing of a firm both lists name', () => {
    const idb = sanction('CNN Caucasia LLC', { source: 'idb', sanctionedBy: 'IDB' });
    const bank = sanction('CNN CAUCASIA LLC', {
      id: 'wb-caucasia',
      source: 'worldbank',
      sanctionedBy: 'IDB cross debarment',
    });
    const [match] = matchParticipant(
      { name: 'CNN Caucasia', country: null },
      prepareRadarSanctions([idb, bank]),
      DATES,
    );
    expect(match?.entry.id).toBe('wb-caucasia');
  });

  it('counts a firm both lists name once among the country`s listed firms', () => {
    const idb = sanction('ROYAL DIZAYN LOYIHA', { country: 'Uzbekistan', source: 'idb' });
    const bank = sanction('Royal Dizayn Loyiha LLC', {
      id: 'wb-royal',
      country: 'Uzbekistan',
      source: 'worldbank',
    });
    const other = sanction('OOO FIDES SOLUTIONS', { country: 'Uzbekistan', source: 'worldbank' });
    expect(listedFrom(prepareRadarSanctions([idb, bank, other]), 'Uzbekistan')).toBe(2);
  });
});

describe('partner screening', () => {
  it('screens a name only when enough of it is left to compare', () => {
    expect(screenable('AO')).toBe(false);
    expect(screenable('UZ LLC')).toBe(false);
    expect(screenable('Royal Dizayn')).toBe(true);
    expect(screenable('ООО «Навои»')).toBe(true);
  });

  it('screens nobody against a missing or a stale list, as the radar', () => {
    expect(sanctionsListState(null, 0, '2026-12-04')).toBe('no_sanctions_list');
    expect(sanctionsListState('2026-12-01T06:00:00.000Z', 0, '2026-12-04')).toBe(
      'no_sanctions_list',
    );
    expect(sanctionsListState('2026-11-19T06:00:00.000Z', 2400, '2026-12-04')).toBe(
      'stale_sanctions_list',
    );
    expect(sanctionsListState('2026-11-20T06:00:00.000Z', 2400, '2026-12-04')).toBeNull();
  });
});
