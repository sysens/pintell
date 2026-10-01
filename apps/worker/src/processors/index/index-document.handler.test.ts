import type { PdfSpan } from '@pintell/documents/extract';
import { documentSourceKey } from '@pintell/search';
import { describe, expect, it } from 'vitest';

import { testContext, testSettings } from '../../testing/fakes.js';
import {
  embedding,
  MemoryIndexStore,
  objectStore,
  RecordingIndexer,
} from './__fixtures__/index-fakes.js';
import { IndexDocumentHandler } from './index-document.handler.js';
import type { IndexableDocument } from './index-store.js';

const context = testContext({ queue: 'index', name: 'index-document' });
const MIRRORED = '0190c5a4-0000-7000-8000-0000000000b1';
const UPLOAD = '0190c5a4-0000-7000-8000-0000000000b2';
const PDF = '0190c5a4-0000-7000-8000-0000000000b3';
const PROSE =
  'The Consultant shall supervise the construction works. The assignment lasts eighteen months. ' +
  'Reports are due monthly and at completion of each phase of the works.';

function line(page: number, index: number, text: string, ordinal: number): PdfSpan {
  return {
    spanId: `p${String(page)}_l${String(index)}`,
    page,
    ordinal,
    text,
    x0: 50,
    top: 100 + index * 14,
    x1: 500,
    bottom: 112 + index * 14,
    pageWidth: 595,
    pageHeight: 842,
  };
}

function document(id: string, overrides: Partial<IndexableDocument>): IndexableDocument {
  return {
    id,
    origin: 'mirrored',
    ownerOrganizationId: null,
    format: 'html',
    status: 'fetched',
    storageKey: null,
    text: PROSE,
    noticeId: 'OP-1',
    ...overrides,
  };
}

function setup(indexing: boolean) {
  const store = new MemoryIndexStore();
  store.documents.set(MIRRORED, document(MIRRORED, {}));
  store.documents.set(
    UPLOAD,
    document(UPLOAD, {
      origin: 'uploaded',
      ownerOrganizationId: 'org-1',
      format: 'text',
      storageKey: `uploads/org-1/${UPLOAD}`,
      text: `# Scope\n\n${PROSE}\n\n# Team\n\nThe team leader has fifteen years of experience in supervision.`,
    }),
  );
  const lines = [
    'Section 1. The Consultant shall supervise the construction works.',
    'The assignment lasts eighteen months and covers two regions of the country.',
  ];
  store.documents.set(
    PDF,
    document(PDF, { format: 'pdf', text: lines.join('\n'), noticeId: null }),
  );
  store.spanRows.set(
    PDF,
    lines.map((text, index) => line(1, index + 1, text, index)),
  );
  const indexer = new RecordingIndexer();
  const handler = new IndexDocumentHandler(
    store,
    objectStore(new Map()),
    indexer,
    embedding(),
    testSettings({ indexing }),
  );
  return { store, indexer, handler };
}

describe('IndexDocumentHandler', () => {
  it('waits for INDEXING_ENABLED before embedding a mirrored document', async () => {
    const { handler, indexer } = setup(false);
    await expect(handler.handle({ documentId: MIRRORED }, context)).resolves.toEqual({
      skipped: 'indexing_disabled',
    });
    expect(indexer.decided).toEqual([]);
  });

  it("indexes an organization's upload regardless, privately and by structure", async () => {
    const { handler, indexer } = setup(false);
    const result = await handler.handle({ documentId: UPLOAD }, context);
    const [input] = indexer.indexed;
    expect(input).toMatchObject({
      sourceKey: documentSourceKey(UPLOAD),
      kind: 'document',
      documentId: UPLOAD,
      noticeId: 'OP-1',
      ownerOrganizationId: 'org-1',
    });
    expect(input?.chunks[0]?.headingPath).toEqual(['Scope']);
    expect(result).toMatchObject({ status: 'indexed', chunker: 'structured', private: true });
  });

  it('files a mirrored document under its first notice, publicly, in sentence chunks', async () => {
    const { handler, indexer } = setup(true);
    const result = await handler.handle({ documentId: MIRRORED }, context);
    expect(indexer.indexed[0]).toMatchObject({ noticeId: 'OP-1', ownerOrganizationId: undefined });
    expect(result).toMatchObject({ chunker: 'sentences', private: false, fallback: null });
  });

  it('cuts a PDF along its line index so citations can draw their lines', async () => {
    const { handler, indexer } = setup(true);
    await handler.handle({ documentId: PDF }, context);
    const [input] = indexer.indexed;
    expect(input?.noticeId).toBeUndefined();
    expect(input?.chunks[0]).toMatchObject({ page: 1, charStart: 0 });
  });

  it('does not chunk a source the index already holds current', async () => {
    const { handler, indexer } = setup(true);
    indexer.decision = { index: false, reason: 'current' };
    const result = await handler.handle({ documentId: PDF }, context);
    expect(indexer.indexed[0]?.chunks).toEqual([]);
    expect(result).toMatchObject({ status: 'skipped', chunker: null });
  });

  it('skips a document that is not stored', async () => {
    const { handler } = setup(true);
    await expect(
      handler.handle({ documentId: '0190c5a4-0000-7000-8000-0000000000ff' }, context),
    ).resolves.toEqual({ skipped: 'missing' });
  });
});
