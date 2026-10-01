import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { requirement, solo } from './__fixtures__/bids.js';
import { evaluateRequirement } from './requirement.js';
import { matchText } from './text-match.js';

describe('matchText', () => {
  it('matches a declaration that names the required standard, edition and all', () => {
    expect(matchText('ISO 9001:2015', 'ISO 9001')).toBe('match');
    expect(matchText('iso9001', 'ISO 9001')).toBe('match');
    expect(matchText('ISO 9001, ISO 14001', 'ISO 14001')).toBe('match');
    expect(matchText('Republic of Uzbekistan', 'Uzbekistan')).toBe('match');
  });

  it('fails a different standard or an unrelated name', () => {
    expect(matchText('ISO 9001', 'ISO 14001')).toBe('mismatch');
    expect(matchText('Kazakhstan', 'Uzbekistan')).toBe('mismatch');
    expect(matchText('UK', 'Ukraine')).toBe('mismatch');
  });

  it('leaves open what the declaration cannot settle', () => {
    expect(matchText('ISO 9001', 'ISO 9001:2015')).toBe('undecided');
    expect(matchText('Quality management system', 'Quality certificate')).toBe('undecided');
    expect(matchText('Quality management certificate', 'ISO 9001')).toBe('undecided');
  });
});

describe('a certificate criterion', () => {
  const holdsIso = requirement({
    kind: 'exists',
    entity: 'certificates',
    where: [{ field: 'name', op: '==', value: 'ISO 9001' }],
  } satisfies ExpressionNode);
  const verdict = (names: string[]) =>
    evaluateRequirement(holdsIso, solo({}, { certificates: names.map((name) => ({ name })) }))
      .verdict;

  it('is met by "ISO 9001:2015" — never a false failure', () => {
    expect(verdict(['ISO 9001:2015'])).toBe('satisfied');
  });

  it('fails only when every certificate is a different one', () => {
    expect(verdict(['ISO 14001:2015', 'OHSAS 18001'])).toBe('failed');
  });

  it('stays unknown when a certificate might be the one asked for', () => {
    expect(verdict(['Quality management certificate'])).toBe('unknown');
    const edition = requirement({
      kind: 'exists',
      entity: 'certificates',
      where: [{ field: 'name', op: '==', value: 'ISO 9001:2015' }],
    } satisfies ExpressionNode);
    const result = evaluateRequirement(edition, solo({}, { certificates: [{ name: 'ISO 9001' }] }));
    expect(result.verdict).toBe('unknown');
  });
});
