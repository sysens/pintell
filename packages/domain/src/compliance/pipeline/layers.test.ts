import { describe, expect, it } from 'vitest';

import { orderDocuments, requirementSection } from './layers.js';

const doc = (kind: 'tor' | 'rfp_section' | 'notice' | 'esrs', url: string) => ({ kind, url });

describe('compliance document rules', () => {
  it('reads an RFP section beside the ToR while RFP_IN_TOR_COMPLIANCE is on, and not at all when off', () => {
    const documents = [
      doc('esrs', 'd'),
      doc('rfp_section', 'b'),
      doc('notice', 'c'),
      doc('tor', 'a'),
    ];
    expect(orderDocuments(documents, { rfpInTor: true }).map((d) => d.url)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
    expect(orderDocuments(documents, { rfpInTor: false }).map((d) => d.url)).toEqual([
      'a',
      'c',
      'd',
    ]);
  });

  it('files a requirement under the notice or the ToR by where it was read', () => {
    expect(requirementSection(null)).toBe('notice');
    expect(requirementSection('notice')).toBe('notice');
    expect(requirementSection('tor')).toBe('tor');
    expect(requirementSection('rfp_section')).toBe('tor');
  });
});
