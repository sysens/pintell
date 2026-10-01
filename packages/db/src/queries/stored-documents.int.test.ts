import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase } from '../__fixtures__/it-database.js';
import type { DatabaseHandle } from '../client.js';
import { documents } from '../schema/documents.js';
import { storedDocumentBytes } from './stored-documents.js';

const HEX = (digit: string) => digit.repeat(64);

describe.skipIf(IT_DATABASE_URL === undefined)('storedDocumentBytes', () => {
  let handle: DatabaseHandle;

  beforeAll(() => {
    handle = openItDatabase();
  });

  afterAll(async () => {
    await handle.close();
  });

  it('counts each stored file once, however many rows share it, and nothing unstored', async () => {
    const before = await storedDocumentBytes(handle.db);
    const shared = {
      storageKey: `documents/aa/${HEX('a')}.pdf`,
      sizeBytes: 1000,
      status: 'fetched' as const,
    };
    await handle.db.insert(documents).values([
      {
        ...shared,
        url: 'https://it.test/one.pdf',
        urlHash: HEX('1'),
        kind: 'tor',
        origin: 'mirrored',
      },
      {
        ...shared,
        url: 'https://it.test/two.pdf',
        urlHash: HEX('2'),
        kind: 'bidding',
        origin: 'mirrored',
      },
      {
        url: 'https://it.test/three.pdf',
        urlHash: HEX('3'),
        kind: 'project_doc',
        origin: 'mirrored',
        storageKey: `documents/bb/${HEX('b')}.pdf`,
        sizeBytes: 500,
        status: 'fetched',
      },
      {
        url: 'https://it.test/four.pdf',
        urlHash: HEX('4'),
        kind: 'project_doc',
        origin: 'mirrored',
      },
    ]);
    expect((await storedDocumentBytes(handle.db)) - before).toBe(1500);
  });
});
