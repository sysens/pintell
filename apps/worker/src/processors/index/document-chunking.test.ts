import type { Chunk } from '@pintell/documents/chunking';
import { canonical } from '@pintell/domain/text';
import { describe, expect, it } from 'vitest';

import { storedZip } from '../../testing/stored-zip.js';
import { chunkDocument, type ChunkingInput, compact } from './document-chunking.js';
import type { IndexableDocument } from './index-store.js';

const PROSE =
  'The Consultant shall supervise the construction works. The assignment lasts eighteen months. ' +
  'Reports are due monthly and at completion of each phase of the works.';

function input(
  overrides: Partial<IndexableDocument>,
  bytes: Uint8Array | null = null,
): ChunkingInput {
  const document: IndexableDocument = {
    id: 'doc-1',
    origin: 'uploaded',
    ownerOrganizationId: 'org-1',
    format: 'docx',
    status: 'fetched',
    storageKey: 'uploads/org-1/doc-1',
    text: PROSE,
    noticeId: 'OP-1',
    ...overrides,
  };
  return {
    document,
    canonicalText: canonical(document.text),
    spans: () => Promise.resolve([]),
    bytes: () => Promise.resolve(bytes),
  };
}

/** The smallest Word file mammoth reads: a Title paragraph and the prose under it. */
function wordDocument(): Uint8Array {
  const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  return storedZip({
    '[Content_Types].xml':
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>',
    '_rels/.rels':
      `<?xml version="1.0"?><Relationships xmlns="${relationships}">` +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>',
    'word/document.xml':
      `<?xml version="1.0"?><w:document xmlns:w="${w}"><w:body>` +
      '<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Scope of work</w:t></w:r></w:p>' +
      `<w:p><w:r><w:t>${PROSE}</w:t></w:r></w:p>` +
      '</w:body></w:document>',
  });
}

function chunk(ordinal: number, text: string): Chunk {
  return {
    ordinal,
    text,
    embedText: text,
    charStart: null,
    charEnd: null,
    page: null,
    headingPath: null,
  };
}

describe('compact', () => {
  it('drops blank passages and renumbers so ordinals run 0..n-1', () => {
    expect(
      compact([chunk(0, 'a'), chunk(1, '  '), chunk(2, 'b')]).map((c) => [c.ordinal, c.text]),
    ).toEqual([
      [0, 'a'],
      [1, 'b'],
    ]);
  });
});

describe('chunkDocument', () => {
  it('falls back to sentences, and says why, when an upload has no stored object', async () => {
    const plan = await chunkDocument(input({ format: 'docx' }, null));
    expect(plan.chunker).toBe('sentences');
    expect(plan.fallback).toBe('the stored object is missing');
    expect(plan.chunks.length).toBeGreaterThan(0);
  });

  it('falls back to sentences when the bytes are not a readable DOCX', async () => {
    const plan = await chunkDocument(
      input({ format: 'docx' }, new TextEncoder().encode('not a zip')),
    );
    expect(plan.chunker).toBe('sentences');
    expect(plan.fallback).toMatch(/DOCX/);
  });

  it('reads a DOCX upload structurally on a thread of its own', async () => {
    const plan = await chunkDocument(input({ format: 'docx' }, wordDocument()));
    expect(plan).toMatchObject({ chunker: 'structured', fallback: null });
    expect(plan.chunks[0]?.headingPath).toEqual(['Scope of work']);
  });

  it('reads an HTML upload structurally, headings included', async () => {
    const html = `<h1>Scope of work</h1><p>${PROSE}</p>`;
    const plan = await chunkDocument(input({ format: 'html' }, new TextEncoder().encode(html)));
    expect(plan.chunker).toBe('structured');
    expect(plan.chunks[0]?.headingPath).toEqual(['Scope of work']);
  });

  it('cuts a PDF without a line index by sentences, and says so', async () => {
    const plan = await chunkDocument(input({ format: 'pdf', origin: 'mirrored' }));
    expect(plan).toMatchObject({ chunker: 'sentences' });
    expect(plan.fallback).toMatch(/line index/);
  });

  it('cuts a mirrored document by sentences over the canonical text', async () => {
    const plan = await chunkDocument(input({ format: 'html', origin: 'mirrored' }));
    expect(plan).toMatchObject({ chunker: 'sentences', fallback: null });
    const text = canonical(PROSE);
    for (const piece of plan.chunks) {
      expect(text.slice(piece.charStart ?? 0, piece.charEnd ?? 0)).toBe(piece.text);
    }
  });
});
