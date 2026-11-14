import { createHash } from 'node:crypto';

import { createIfiClient } from '@ifi/sdk';
import { FakeClock, MockIfiServer } from '@ifi/sdk/testing';
import { contentKey } from '@pintell/documents/storage';
import { describe, expect, it } from 'vitest';

import { TEST_MIRROR, testContext, testSettings } from '../../testing/fakes.js';
import {
  type BytesTarget,
  DocumentBytesStore,
  MirrorDocumentBytesHandler,
  readBounded,
} from './document-bytes.handler.js';
import { documentState, NOW, TOR_ID } from './__fixtures__/feed-samples.js';

const BYTES = new TextEncoder().encode('%PDF-1.7 the terms of reference');
const SHA = createHash('sha256').update(BYTES).digest('hex');
const LOCAL_ID = '11111111-1111-4111-8111-111111111111';

class MemoryBytesStore extends DocumentBytesStore {
  target_: BytesTarget | null = {
    id: LOCAL_ID,
    ifiId: TOR_ID,
    sha256: SHA,
    storageKey: null,
    format: 'pdf',
    contentType: 'application/pdf',
    sizeBytes: BYTES.byteLength,
  };
  recorded: string | null = null;
  stored = 0;

  target(): Promise<BytesTarget | null> {
    return Promise.resolve(this.target_);
  }
  recordKey(_id: string, _sha256: string, key: string): Promise<boolean> {
    this.recorded = key;
    return Promise.resolve(true);
  }
  storedBytes(): Promise<number> {
    return Promise.resolve(this.stored);
  }
}

class MemoryObjects {
  readonly puts: { key: string; size: number }[] = [];

  putContent(bytes: Uint8Array, options: { readonly suffix: string }) {
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const key = contentKey(sha256, options.suffix);
    this.puts.push({ key, size: bytes.byteLength });
    return Promise.resolve({ key, sha256, size: bytes.byteLength, created: true });
  }
}

async function setup(mode: 'shadow' | 'write' = 'write') {
  const server = await MockIfiServer.create({ clock: new FakeClock(NOW) });
  server.data.documents.push({ metadata: documentState({ sha256: SHA }), content: BYTES });
  const client = createIfiClient(server.clientOptions(await server.registerClient()));
  const store = new MemoryBytesStore();
  const objects = new MemoryObjects();
  const settings = { ...testSettings(), mirror: { ...TEST_MIRROR, mode } };
  const handler = new MirrorDocumentBytesHandler(client, store, objects, settings);
  return { server, store, objects, handler };
}

const context = testContext({ queue: 'mirror', name: 'mirror-document-bytes' });

describe('MirrorDocumentBytesHandler', () => {
  it('copies the verified bytes where the harvest would have stored them', async () => {
    const { store, objects, handler } = await setup();
    const result = await handler.handle({ documentId: LOCAL_ID, reason: 'read' }, context);
    const key = contentKey(SHA, '.pdf');
    expect(result).toMatchObject({ stored: key, bytes: BYTES.byteLength, recorded: true });
    expect(objects.puts).toEqual([{ key, size: BYTES.byteLength }]);
    expect(store.recorded).toBe(key);
  });

  it('leaves documents to the harvest outside write mode', async () => {
    const { handler, objects } = await setup('shadow');
    await expect(
      handler.handle({ documentId: LOCAL_ID, reason: 'read' }, context),
    ).resolves.toEqual({
      skipped: 'mirror_not_writing',
    });
    expect(objects.puts).toEqual([]);
  });

  it('skips what is stored, unmapped, or past the storage cap for an eager copy', async () => {
    const { handler, store } = await setup();
    store.stored = Number.MAX_SAFE_INTEGER;
    await expect(
      handler.handle({ documentId: LOCAL_ID, reason: 'eager' }, context),
    ).resolves.toEqual({
      skipped: 'storage_full',
    });
    store.target_ = { ...(store.target_ ?? ({} as BytesTarget)), storageKey: 'documents/x' };
    await expect(
      handler.handle({ documentId: LOCAL_ID, reason: 'read' }, context),
    ).resolves.toEqual({
      skipped: 'stored',
    });
    store.target_ = { ...store.target_, storageKey: null, ifiId: null };
    await expect(
      handler.handle({ documentId: LOCAL_ID, reason: 'read' }, context),
    ).resolves.toEqual({
      skipped: 'not_mirrored',
    });
  });

  it('does not record bytes of another version than the row names', async () => {
    const { handler, store } = await setup();
    store.target_ = { ...(store.target_ ?? ({} as BytesTarget)), sha256: 'f'.repeat(64) };
    await expect(
      handler.handle({ documentId: LOCAL_ID, reason: 'read' }, context),
    ).resolves.toMatchObject({
      skipped: 'version_moved',
    });
    expect(store.recorded).toBeNull();
  });

  it('refuses a stream larger than the cap', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(8));
        controller.enqueue(new Uint8Array(8));
        controller.close();
      },
    });
    await expect(readBounded(stream, 10)).rejects.toThrow(RangeError);
  });
});
