import type { CapturedFile } from '@pintell/sources';
import { describe, expect, it } from 'vitest';

import { FixedClock } from '../../testing/fakes.js';
import { MemoryCapturedDocuments, MemoryDocumentContent } from '../../testing/fakes-listing.js';
import { storedZip } from '../../testing/stored-zip.js';
import { archiveSourceKey, memberSourceKey } from './captured-archive.js';
import { CapturedFileRun } from './captured-files.js';

const ARCHIVE_KEY = 'ebrd:EBRD-45789053:107:0';

function captured(bytes: Uint8Array, filename: string): CapturedFile {
  return {
    noticeId: 'EBRD-45789053',
    attachment: {
      title: filename,
      description: '6. Requirements',
      url: null,
      kind: 'tor',
      sourceKey: ARCHIVE_KEY,
      version: filename,
    },
    bytes,
    contentType: 'application/octet-stream',
    filename,
  };
}

function captureRun() {
  const store = new MemoryCapturedDocuments();
  const content = new MemoryDocumentContent();
  const objects = {
    putContent: (bytes: Uint8Array) =>
      Promise.resolve({ key: 'documents/k', sha256: 'k', size: bytes.byteLength, created: true }),
  };
  const run = new CapturedFileRun(store, content, objects, new FixedClock(new Date('2026-09-30')));
  return { store, content, run };
}

// Each archive opens on its own thread, which compiles 7-Zip's WebAssembly first.
describe('CapturedFileRun with an archive', { timeout: 90_000 }, () => {
  it('stores each document inside under the archive key, named by section and archive', async () => {
    const { store, content, run } = captureRun();
    const zip = storedZip({
      'Section VI/VI-1 Scope of Works.txt': 'The Contractor shall build the transformer station.',
      'Section VI/D-01.dwg': 'a drawing',
    });
    await run.save(captured(zip, 'Technical Requirements.zip'));
    expect(store.identities).toEqual([
      {
        sourceKey: `${ARCHIVE_KEY}!/Section VI/VI-1 Scope of Works.txt`,
        version: 'Technical Requirements.zip',
        kind: 'tor',
        title: '6. Requirements — Technical Requirements.zip',
        filename: 'VI-1 Scope of Works.txt',
      },
    ]);
    expect(content.saved[0]?.content.text).toContain('transformer station');
    expect(run.skipped).toEqual([
      {
        archive: 'Technical Requirements.zip',
        path: 'Section VI/D-01.dwg',
        reason: 'not_a_document',
      },
    ]);
  });

  it('stores an archive with nothing to read whole, so it is named and not fetched again', async () => {
    const { store, run } = captureRun();
    await run.save(captured(storedZip({ 'D-01.dwg': 'a drawing' }), 'Drawings.zip'));
    expect(store.identities.map((identity) => identity.sourceKey)).toEqual([ARCHIVE_KEY]);
  });

  it('stores a file that is no archive as it is', async () => {
    const { store, run } = captureRun();
    await run.save(captured(new TextEncoder().encode('%PDF-1.4'), 'VI - Requirements.pdf'));
    expect(store.identities).toMatchObject([{ sourceKey: ARCHIVE_KEY, title: '6. Requirements' }]);
  });
});

describe('member source keys', () => {
  it('lead back to the archive they came from', () => {
    const key = memberSourceKey(ARCHIVE_KEY, 'Section VI/spec.pdf');
    expect(archiveSourceKey(key)).toBe(ARCHIVE_KEY);
    expect(archiveSourceKey(ARCHIVE_KEY)).toBe(ARCHIVE_KEY);
  });
});
