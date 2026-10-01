import { Readable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { SourceLogosService } from './source-logos.service.js';

const RECORD = { storageKey: 'logos/adb/x.gif', contentType: 'image/gif' };

describe('SourceLogosService', () => {
  it('streams the stored logo under the type it was checked as', async () => {
    const service = new SourceLogosService(
      { find: () => Promise.resolve(RECORD) },
      {
        getObjectStream: () =>
          Promise.resolve({ body: Readable.from(['GIF89a']), size: 6, contentType: null }),
      },
    );
    expect(await service.logo('adb')).toMatchObject({ contentType: 'image/gif', size: 6 });
  });

  it('answers 404 before the first refresh, and when the stored object has gone', async () => {
    const none = new SourceLogosService(
      { find: () => Promise.resolve(null) },
      { getObjectStream: () => Promise.resolve(null) },
    );
    await expect(none.logo('adb')).rejects.toMatchObject({ code: 'not_found', status: 404 });
    const gone = new SourceLogosService(
      { find: () => Promise.resolve(RECORD) },
      { getObjectStream: () => Promise.resolve(null) },
    );
    await expect(gone.logo('adb')).rejects.toMatchObject({ status: 404 });
  });
});
