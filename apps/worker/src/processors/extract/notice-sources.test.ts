import { describe, expect, it } from 'vitest';

import type { LinkedDocument } from './extraction-store.js';
import { chooseDocuments } from './notice-sources.js';

const ROWS = [
  'Position | Education | Total experience, years',
  'Contract Manager | higher engineering | 10',
  'Site Manager | higher civil engineering | 7',
];

function linked(id: string, text: string, names: readonly string[] = []): LinkedDocument {
  return {
    id,
    kind: 'tor',
    url: null,
    status: 'fetched',
    textChars: text.length,
    fetchedAt: new Date('2026-12-01T00:00:00Z'),
    linkedAt: new Date('2026-12-01T00:00:00Z'),
    names,
    text,
  };
}

describe('chooseDocuments', () => {
  it('shows the model a table row by row, not folded into one run (EBRD-36513076)', () => {
    const text = `Key Personnel\r\n\r\n${ROWS.join('\r\n')}\r\n${'The Contractor shall staff the site. '.repeat(20)}`;
    const [document] = chooseDocuments([linked('requirements', text)]).documents;
    expect(document?.text.split('\n').slice(0, 4)).toEqual(['Key Personnel', ...ROWS]);
    expect(document?.url).toBe('requirements');
  });

  it('still reads the qualification criteria besides the others', () => {
    const filler = 'The Participant shall meet the requirement. '.repeat(20);
    const { documents } = chooseDocuments([
      linked('criteria', filler, ['IV - Eligibility and Qualification Criteria (W).docx']),
      linked('requirements', `${ROWS.join('\n')}\n${filler}`),
    ]);
    expect(documents.map((document) => [document.id, document.qualificationCriteria])).toEqual([
      ['criteria', true],
      ['requirements', false],
    ]);
  });
});
