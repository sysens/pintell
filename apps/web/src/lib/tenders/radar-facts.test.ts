import { describe, expect, it } from 'vitest';

import { SAMPLE_FACTS } from '@/testing/radar-fixtures';

import { radarFactValues, type FactLabels } from './radar-facts';

const LABELS: FactLabels = {
  role: (role) => `<${role}>`,
  millions: (amount, currency) => `${currency === 'USD' ? 'US$' : currency} ${amount} m`,
  none: '—',
  period: (from, until) => (until === null ? `since ${from}` : `${from} to ${until}`),
};

describe('radarFactValues', () => {
  it('prints money in its own currency and shares as percentages', () => {
    const values = radarFactValues(
      { kind: 'lowest_bid_not_awarded', facts: SAMPLE_FACTS.lowest_bid_not_awarded },
      'en',
      LABELS,
    );
    expect(values).toMatchObject({
      lowestPrice: 'UZS 221,503,304',
      winnerPrice: 'UZS 290,000,000',
      gap: '31%',
    });
  });

  it('keeps a decimal on small shares and reads `percent` as already in percent', () => {
    const values = radarFactValues(
      { kind: 'idle_financing', facts: SAMPLE_FACTS.idle_financing },
      'en',
      LABELS,
    );
    expect(values).toMatchObject({
      percent: '2.3%',
      share: '84%',
      revised: 'US$ 67.7 m',
      effective: '28 August 2024',
    });
  });

  it('prints an older ISR amount in the currency it was reported in', () => {
    const values = radarFactValues(
      {
        kind: 'cancellation',
        facts: { loan: 'IDA-H7580', original: 6.6, cancelled: 1.2, currency: 'XDR', share: 0.18 },
      },
      'en',
      LABELS,
    );
    expect(values).toMatchObject({ original: 'XDR 6.6 m', cancelled: 'XDR 1.2 m', share: '18%' });
  });

  it('keeps counts as numbers so a message can choose a plural', () => {
    const values = radarFactValues(
      { kind: 'submission_period_short', facts: SAMPLE_FACTS.submission_period_short },
      'uz',
      LABELS,
    );
    expect(values).toMatchObject({ businessDays: 4, minimum: 10, deadline: '10-sentabr 2026-yil' });
  });

  it('passes yes/no facts to a select and fills a missing fact with a dash', () => {
    const values = radarFactValues(
      { kind: 'sanctioned_name_match', facts: SAMPLE_FACTS.sanctioned_name_match },
      'en',
      LABELS,
    );
    expect(values).toMatchObject({
      role: '<evaluated>',
      debarredOnDate: 'true',
      barsBankTenders: 'null',
      listedCountry: 'Haiti',
    });
    const open = radarFactValues(
      {
        kind: 'sanctioned_name_match',
        facts: { ...SAMPLE_FACTS.sanctioned_name_match, until: null },
      },
      'en',
      LABELS,
    );
    expect(open.until).toBe('—');
    expect(open.period).toBe('since 29 November 2021');
  });

  it('joins a deadline`s date, time and zone into one value per side', () => {
    const values = radarFactValues(
      { kind: 'deadline_time_differs', facts: SAMPLE_FACTS.deadline_time_differs },
      'en',
      LABELS,
    );
    expect(values).toMatchObject({
      text: '15 October 2025 17:00 (Tashkent time)',
      field: '15 October 2025 15:00',
    });
  });
});
