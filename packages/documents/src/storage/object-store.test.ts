import { createHash } from 'node:crypto';
import { text } from 'node:stream/consumers';

import { describe, expect, it } from 'vitest';

import { S3_ERROR, scriptedStore } from '../__fixtures__/s3.js';
import { sourceLogoKey } from './keys.js';

const BYTES = Buffer.from('%PDF-1.4 terms of reference');
const SHA = createHash('sha256').update(BYTES).digest('hex');
const KEY = `documents/${SHA.slice(0, 2)}/${SHA}.pdf`;
const PATH = `/pintell-documents/${KEY}`;

describe('ObjectStore.putContent', () => {
  it('uploads new bytes under their hash with a conditional, integrity-checked write', async () => {
    const { store, requests } = scriptedStore((request) =>
      request.method === 'HEAD'
        ? { statusCode: 404 }
        : { statusCode: 200, headers: { etag: '"x"' } },
    );

    const stored = await store.putContent(BYTES, {
      suffix: '.pdf',
      contentType: 'application/pdf',
    });

    expect(stored).toEqual({ key: KEY, sha256: SHA, size: BYTES.length, created: true });
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      `HEAD ${PATH}`,
      `PUT ${PATH}`,
    ]);
    expect(requests[1]?.headers).toMatchObject({
      'content-type': 'application/pdf',
      'content-length': String(BYTES.length),
      'content-md5': createHash('md5').update(BYTES).digest('base64'),
      'if-none-match': '*',
      'x-amz-meta-sha256': SHA,
    });
  });

  it('skips the upload when the same bytes are already stored', async () => {
    const { store, requests } = scriptedStore(() => ({
      statusCode: 200,
      headers: { 'content-length': String(BYTES.length), 'content-type': 'application/pdf' },
    }));

    expect(
      await store.putContent(BYTES, { suffix: '.pdf', contentType: 'application/pdf' }),
    ).toMatchObject({ created: false });
    expect(requests.map((request) => request.method)).toEqual(['HEAD']);
  });

  it('keeps content-addressed bytes under a caller-chosen key (bank logos)', async () => {
    const { store, requests } = scriptedStore((request) =>
      request.method === 'HEAD' ? { statusCode: 404 } : { statusCode: 200 },
    );

    const stored = await store.putContent(BYTES, {
      suffix: '.svg',
      contentType: 'image/svg+xml',
      keyFor: (sha256, suffix) => sourceLogoKey('ebrd', sha256, suffix),
    });

    expect(stored.key).toBe(`logos/ebrd/${SHA}.svg`);
    expect(requests[1]?.path).toContain(`/logos/ebrd/${SHA}.svg`);
  });

  it('treats losing a concurrent write as already stored', async () => {
    const { store } = scriptedStore((request) =>
      request.method === 'HEAD'
        ? { statusCode: 404 }
        : { statusCode: 412, body: S3_ERROR('PreconditionFailed') },
    );

    expect(
      await store.putContent(BYTES, { suffix: '.pdf', contentType: 'application/pdf' }),
    ).toMatchObject({ created: false });
  });

  it('replaces a truncated object under a content key', async () => {
    const { store, requests } = scriptedStore((request) =>
      request.method === 'HEAD'
        ? { statusCode: 200, headers: { 'content-length': '3' } }
        : { statusCode: 200 },
    );

    expect(
      await store.putContent(BYTES, { suffix: '.pdf', contentType: 'application/pdf' }),
    ).toMatchObject({ created: true });
    expect(requests[1]?.headers).not.toHaveProperty('if-none-match');
  });

  it('surfaces any other storage failure', async () => {
    const { store } = scriptedStore((request) =>
      request.method === 'HEAD'
        ? { statusCode: 404 }
        : { statusCode: 403, body: S3_ERROR('AccessDenied') },
    );

    await expect(
      store.putContent(BYTES, { suffix: '.pdf', contentType: 'application/pdf' }),
    ).rejects.toThrow();
  });

  it('refuses an invalid suffix', async () => {
    const { store } = scriptedStore(() => ({ statusCode: 404 }));
    await expect(
      store.putContent(BYTES, { suffix: '/../x', contentType: 'application/pdf' }),
    ).rejects.toThrow(RangeError);
  });
});

describe('ObjectStore reads', () => {
  it('reports size and type, or null for a missing object', async () => {
    const { store } = scriptedStore((request) =>
      request.path.endsWith('/present')
        ? {
            statusCode: 200,
            headers: { 'content-length': '42', 'content-type': 'text/plain', etag: '"e"' },
          }
        : { statusCode: 404 },
    );

    expect(await store.headObject('present')).toMatchObject({
      size: 42,
      contentType: 'text/plain',
      etag: '"e"',
    });
    expect(await store.headObject('absent')).toBeNull();
  });

  it('streams an object and returns null when it is gone', async () => {
    const { store } = scriptedStore((request) =>
      request.path.endsWith('/present')
        ? {
            statusCode: 200,
            headers: { 'content-length': '5', 'content-type': 'text/plain' },
            body: 'hello',
          }
        : { statusCode: 404, body: S3_ERROR('NoSuchKey') },
    );

    const object = await store.getObjectStream('present');
    expect(object === null ? null : await text(object.body)).toBe('hello');
    expect(object).toMatchObject({ size: 5, contentType: 'text/plain' });
    expect(await store.getObjectStream('absent')).toBeNull();
  });

  it('deletes by key', async () => {
    const { store, requests } = scriptedStore(() => ({ statusCode: 204 }));
    await store.deleteObject('uploads/org_1/doc_1');
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'DELETE /pintell-documents/uploads/org_1/doc_1',
    ]);
  });
});

describe('ObjectStore.verifyUpload', () => {
  const head = (length: string, type: string) => () => ({
    statusCode: 200,
    headers: { 'content-length': length, 'content-type': type },
  });

  it('accepts an object with the declared size and type', async () => {
    const { store } = scriptedStore(head('10', 'application/pdf'));
    expect(
      await store.verifyUpload('uploads/o/d', { size: 10, contentType: 'application/pdf' }),
    ).toMatchObject({ ok: true });
  });

  it('names what does not match', async () => {
    expect(
      await scriptedStore(head('11', 'application/pdf')).store.verifyUpload('k', {
        size: 10,
        contentType: 'application/pdf',
      }),
    ).toEqual({
      ok: false,
      reason: 'size_mismatch',
    });
    expect(
      await scriptedStore(head('10', 'text/plain')).store.verifyUpload('k', {
        size: 10,
        contentType: 'application/pdf',
      }),
    ).toEqual({
      ok: false,
      reason: 'type_mismatch',
    });
    expect(
      await scriptedStore(() => ({ statusCode: 404 })).store.verifyUpload('k', {
        size: 10,
        contentType: 'application/pdf',
      }),
    ).toEqual({
      ok: false,
      reason: 'missing',
    });
  });
});
