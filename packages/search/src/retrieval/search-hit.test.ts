import { chatSourceSchema, searchResultSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { hitRow } from '../__fixtures__/hits.js';
import type { AssembledHit } from './assemble.js';
import { type HitRow, snippetOf, titleOf } from './hit-row.js';
import {
  citationFor,
  toChatPassage,
  toChatSource,
  toSearchHit,
  toSearchResult,
} from './search-hit.js';
import type { PdfLocation } from './spans.js';

const DOCUMENT = '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2';
const CHUNK = '0b0f8a3e-4b7e-5c1d-8f00-9d1a2b3c4d5e';

function assembled(row: HitRow): AssembledHit {
  return {
    row,
    noticeId: row.noticeId,
    content: row.text,
    score: 1 / 61,
    similarity: 0.83,
    ranks: { dense: 1, lexical: null },
    matchedBy: ['dense'],
    tenderOpen: true,
  };
}

const PDF: PdfLocation = {
  page: 4,
  pageWidth: 595.28,
  pageHeight: 841.89,
  spanIds: ['p4_l7'],
  boxes: [{ x0: 72, top: 200, x1: 510, bottom: 212 }],
};

const documentRow = hitRow({
  id: CHUNK,
  sourceType: 'document',
  documentId: DOCUMENT,
  ownerOrganizationId: 'org_1',
  page: 4,
  documentTitle: null,
  documentFilename: 'ToR_final.pdf',
});

describe('toSearchHit', () => {
  it('carries what the citation dock needs', () => {
    const hit = toSearchHit(assembled(documentRow), PDF);
    expect(hit).toMatchObject({
      chunkId: CHUNK,
      sourceType: 'document',
      documentId: DOCUMENT,
      isPrivate: true,
      title: 'ToR_final.pdf',
      page: 4,
      located: true,
      pdf: PDF,
      tenderOpen: true,
      similarity: 0.83,
    });
  });

  it('marks a passage the chunker could not place', () => {
    expect(
      toSearchHit(assembled(hitRow({ id: CHUNK, charStart: 0, charEnd: 0 })), null).located,
    ).toBe(false);
  });
});

describe('citationFor', () => {
  it('draws line boxes for a PDF passage whose lines were found', () => {
    expect(citationFor(toSearchHit(assembled(documentRow), PDF))).toEqual({
      kind: 'pdf',
      documentId: DOCUMENT,
      page: 4,
      pageWidth: 595.28,
      pageHeight: 841.89,
      boxes: PDF.boxes,
    });
  });

  it('falls back to text offsets otherwise', () => {
    const hit = toSearchHit(assembled(hitRow({ id: CHUNK, charStart: 40, charEnd: 180 })), null);
    expect(citationFor(hit)).toEqual({
      kind: 'text',
      chunkId: CHUNK,
      documentId: null,
      start: 40,
      end: 180,
    });
  });
});

describe('contract adapters', () => {
  it('produce a valid search result row', () => {
    const result = toSearchResult(toSearchHit(assembled(documentRow), PDF));
    expect(searchResultSchema.parse(result)).toEqual(result);
  });

  it('produce a valid chat source entry at the given index', () => {
    const source = toChatSource(toSearchHit(assembled(documentRow), null), 2);
    expect(chatSourceSchema.parse(source)).toEqual(source);
    expect(source.index).toBe(2);
  });

  it('produce the passage the chat request builder reads', () => {
    const passage = toChatPassage(toSearchHit(assembled(documentRow), null));
    expect(passage).toEqual({
      id: CHUNK,
      noticeId: documentRow.noticeId,
      title: 'ToR_final.pdf',
      content: documentRow.text,
      sourceType: 'document',
      tenderOpen: true,
    });
  });
});

describe('titleOf', () => {
  it('prefers the document title, then its filename, for document passages', () => {
    expect(
      titleOf(hitRow({ id: 'a', documentId: DOCUMENT, documentTitle: ' Terms of Reference ' })),
    ).toBe('Terms of Reference');
  });

  it('uses the notice title, then the project, then the id, for notice passages', () => {
    expect(titleOf(hitRow({ id: 'a', noticeTitle: null, projectName: 'Road Upgrade' }))).toBe(
      'Road Upgrade',
    );
    expect(
      titleOf(hitRow({ id: 'a', noticeId: 'OP9', noticeTitle: '  ', projectName: null })),
    ).toBe('OP9');
  });
});

describe('snippetOf', () => {
  it('collapses whitespace and keeps short passages whole', () => {
    expect(snippetOf('  Bid  security:\n USD 10,000 ')).toBe('Bid security: USD 10,000');
  });

  it('cuts a long passage at a word and marks the cut', () => {
    const snippet = snippetOf(`${'turnover '.repeat(60)}end`, 50);
    expect(snippet.endsWith('turnover…')).toBe(true);
    expect(snippet.length).toBeLessThanOrEqual(51);
  });
});
