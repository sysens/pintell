import { describe, expect, it } from 'vitest';

import {
  contentHash,
  decideIndexing,
  documentSourceKey,
  INDEX_PIPELINE_VERSION,
  noticeSourceKey,
  type RecordedSource,
  sourceScopeOf,
} from './source.js';

const HASH = contentHash('The Bidder shall have an average annual turnover of USD 2 million.');
const MODEL = 'gemini-embedding-001';
const incoming = { contentHash: HASH, embedModel: MODEL, pipelineVersion: INDEX_PIPELINE_VERSION };

function recorded(overrides: Partial<RecordedSource> = {}): RecordedSource {
  return {
    contentHash: HASH,
    status: 'indexed',
    embedModel: MODEL,
    pipelineVersion: INDEX_PIPELINE_VERSION,
    chunkCount: 4,
    ...overrides,
  };
}

describe('decideIndexing', () => {
  it('skips a source whose text, model and pipeline all match', () => {
    expect(decideIndexing(recorded(), incoming)).toEqual({ index: false, reason: 'current' });
  });

  it('indexes a source never seen', () => {
    expect(decideIndexing(null, incoming)).toEqual({ index: true, reason: 'new' });
  });

  it('retries a failed source whatever else matches', () => {
    expect(decideIndexing(recorded({ status: 'failed' }), incoming)).toEqual({
      index: true,
      reason: 'retry_failed',
    });
  });

  it('re-embeds changed text', () => {
    expect(decideIndexing(recorded({ contentHash: contentHash('old') }), incoming).reason).toBe(
      'content_changed',
    );
  });

  it('re-embeds after a pipeline change', () => {
    expect(decideIndexing(recorded({ pipelineVersion: 0 }), incoming).reason).toBe(
      'pipeline_changed',
    );
  });

  it('re-embeds vectors from another model: two models’ vectors are not comparable', () => {
    expect(decideIndexing(recorded({ embedModel: 'text-embedding-004' }), incoming).reason).toBe(
      'model_changed',
    );
  });

  it('does not re-embed an empty source for a model change alone', () => {
    const empty = recorded({ status: 'empty', embedModel: 'text-embedding-004', chunkCount: 0 });
    expect(decideIndexing(empty, incoming)).toEqual({ index: false, reason: 'current' });
    expect(decideIndexing({ ...empty, pipelineVersion: 0 }, incoming).reason).toBe(
      'pipeline_changed',
    );
  });

  it('re-embeds anything when forced', () => {
    expect(decideIndexing(recorded(), incoming, true)).toEqual({ index: true, reason: 'forced' });
  });
});

describe('sourceScopeOf', () => {
  it('scopes a notice body to its notice', () => {
    expect(
      sourceScopeOf({ sourceKey: noticeSourceKey('OP1'), kind: 'notice', noticeId: 'OP1' }),
    ).toEqual({
      kind: 'notice',
      noticeId: 'OP1',
    });
  });

  it('scopes an award notice body the same way', () => {
    expect(sourceScopeOf({ sourceKey: 'notice:OP2', kind: 'award', noticeId: 'OP2' }).kind).toBe(
      'notice',
    );
  });

  it('scopes a document to its id and keeps the notice it is filed under', () => {
    const id = '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2';
    expect(
      sourceScopeOf({
        sourceKey: documentSourceKey(id),
        kind: 'document',
        documentId: id,
        noticeId: 'OP1',
      }),
    ).toEqual({
      kind: 'document',
      documentId: id,
      noticeId: 'OP1',
    });
  });

  it('refuses a key that names another row', () => {
    expect(() =>
      sourceScopeOf({ sourceKey: 'notice:OP2', kind: 'notice', noticeId: 'OP1' }),
    ).toThrow(RangeError);
    expect(() =>
      sourceScopeOf({ sourceKey: 'document:x', kind: 'document', documentId: 'y' }),
    ).toThrow(RangeError);
  });

  it('refuses missing or contradictory ids', () => {
    expect(() => sourceScopeOf({ sourceKey: 'document:x', kind: 'document' })).toThrow(RangeError);
    expect(() =>
      sourceScopeOf({ sourceKey: 'notice:OP1', kind: 'notice', noticeId: 'OP1', documentId: 'x' }),
    ).toThrow(RangeError);
  });
});

describe('contentHash', () => {
  it('is the SHA-256 hex of the exact text', () => {
    expect(contentHash('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(contentHash('a ')).not.toBe(contentHash('a'));
  });
});
