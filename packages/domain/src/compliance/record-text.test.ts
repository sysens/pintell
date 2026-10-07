import type { CountNode, ExistsNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { solo } from './__fixtures__/bids.js';
import { memberSubject } from './bid.js';
import { evaluateNode } from './evaluate.js';
import { criterionFingerprint } from './fingerprint.js';
import { matchRecordText } from './record-text.js';
import { NO_FX } from './requirement.js';

describe('matchRecordText', () => {
  it('never fails a bidder on the wording of their own prose', () => {
    expect(
      matchRecordText(
        'description',
        'Audit of a World Bank water project',
        'ADB financial due diligence',
      ),
    ).toBe('undecided');
    expect(
      matchRecordText(
        'description',
        'ADB financial due diligence of 12 banks',
        'ADB financial due diligence',
      ),
    ).toBe('match');
    expect(matchRecordText('degree', 'BSc in Finance', "Bachelor's degree")).toBe('undecided');
    expect(matchRecordText('sector', 'Road transport', 'transport')).toBe('match');
  });

  it('reads a region as the countries it covers', () => {
    expect(matchRecordText('country', 'Kazakhstan', 'Central Asia')).toBe('match');
    expect(matchRecordText('country', 'Kyrgyz Republic', 'the CIS countries')).toBe('match');
    expect(matchRecordText('country', 'Georgia', 'CIS and/or South Caucasus')).toBe('match');
    expect(matchRecordText('country', 'Ukraine', 'Eastern Europe and Central Asia')).toBe('match');
    expect(matchRecordText('country', 'Russia', 'Central Asia')).toBe('mismatch');
  });

  it('keeps every other comparison as it was', () => {
    expect(matchRecordText('country', 'Republic of Uzbekistan', 'Uzbekistan')).toBe('match');
    expect(matchRecordText('country', 'Uzbekistan', 'Kazakhstan')).toBe('mismatch');
    expect(matchRecordText('name', 'ISO 14001', 'ISO 9001')).toBe('mismatch');
  });

  it('compares countries by code, never by the words they share', () => {
    // Neither is in the table: open, where a word match would have said "Sudan".
    expect(matchRecordText('country', 'South Sudan', 'Sudan')).toBe('undecided');
    expect(matchRecordText('country', 'Kyrgyzstan', 'Kyrgyz Republic')).toBe('match');
  });

  it('leaves open what it cannot place, and a contested member of a region', () => {
    expect(matchRecordText('country', 'Serbia', 'Western Balkans')).toBe('undecided');
    expect(matchRecordText('country', 'Mongolia', 'Central Asia')).toBe('undecided');
  });
});

describe('record filters on text', () => {
  const dueDiligence: ExistsNode = {
    kind: 'exists',
    entity: 'assignments',
    where: [{ field: 'description', op: '==', value: 'ADB financial due diligence' }],
  };
  const centralAsia: ExistsNode = {
    kind: 'exists',
    entity: 'assignments',
    where: [{ field: 'country', op: '==', value: 'Central Asia' }],
  };
  const bid = solo(
    {},
    {
      assignments: [
        { title: 'Water audit', description: 'Audit of a water utility', country: 'Kazakhstan' },
      ],
    },
  );
  const evaluate = (node: ExistsNode) => evaluateNode(node, memberSubject(bid, 0, false), NO_FX);

  it('asks the bidder rather than failing a mandatory criterion on wording', () => {
    expect(evaluate(dueDiligence).verdict).toBe('unknown');
  });

  it('meets a regional experience requirement with a country inside the region', () => {
    expect(evaluate(centralAsia).verdict).toBe('satisfied');
  });
});

describe('code alternatives in one filter', () => {
  const either = (op: '==' | '!=', codes: string[]): CountNode => ({
    kind: 'count',
    entity: 'contracts',
    op: '>=',
    value: 2,
    where: [{ field: 'subsectors', op, value: codes }],
  });
  const bid = solo(
    {},
    {
      contracts: [
        { title: 'Samarkand water', subsectors: ['water_supply'] },
        { title: 'Bukhara sewers', subsectors: ['sewerage'] },
      ],
    },
  );
  const evaluate = (node: CountNode) => evaluateNode(node, memberSubject(bid, 0, false), NO_FX);

  it('counts one project of each toward "at least 2 in water supply or sewerage"', () => {
    expect(evaluate(either('==', ['water_supply', 'sewerage'])).verdict).toBe('satisfied');
  });

  it('reads != as none of the codes', () => {
    expect(evaluate(either('!=', ['water_supply', 'sewerage'])).verdict).not.toBe('satisfied');
  });

  it('is the same criterion whatever order the codes were written in', () => {
    expect(criterionFingerprint('k', either('==', ['sewerage', 'water_supply']))).toBe(
      criterionFingerprint('k', either('==', ['water_supply', 'sewerage'])),
    );
  });
});
