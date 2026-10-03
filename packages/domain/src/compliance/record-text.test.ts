import type { ExistsNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { solo } from './__fixtures__/bids.js';
import { memberSubject } from './bid.js';
import { evaluateNode } from './evaluate.js';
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
