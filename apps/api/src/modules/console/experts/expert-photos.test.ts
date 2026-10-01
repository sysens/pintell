import { Readable } from 'node:stream';

import type { CopyObjectResult, ObjectHead } from '@pintell/documents/storage';
import { describe, expect, it, vi } from 'vitest';

import { silentLog } from '../../../common/logging/log-sink.js';
import { ExpertPhotos, isStagedPhoto, type PhotoStore } from './expert-photos.js';

const EXPERT = '55555555-5555-4555-8555-555555555555';
const STAGED = 'experts/photos/new/77777777-7777-4777-8777-777777777777';
const OWN = `experts/photos/${EXPERT}/88888888-8888-4888-8888-888888888888`;

function pngHeader(width: number, height: number): Buffer {
  const header = Buffer.from('89504e470d0a1a0a0000000d49484452000000000000000008060000', 'hex');
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return header;
}

interface Stored {
  readonly head?: Partial<ObjectHead> | null;
  readonly bytes?: Buffer;
  readonly copy?: CopyObjectResult | Error;
}

function setup(stored: Stored = {}) {
  const bytes = stored.bytes ?? pngHeader(640, 480);
  const head =
    stored.head === null
      ? null
      : {
          size: 204_800,
          contentType: 'image/png',
          etag: '"v1"',
          lastModified: null,
          ...stored.head,
        };
  const store = {
    presignObjectUpload: vi.fn(() => Promise.reject(new Error('not used'))),
    headObject: vi.fn(() => Promise.resolve(head)),
    getObjectStream: vi.fn(() =>
      Promise.resolve({ body: Readable.from([bytes]), size: bytes.length, contentType: null }),
    ),
    copyObject: vi.fn(() =>
      stored.copy instanceof Error
        ? Promise.reject(stored.copy)
        : Promise.resolve(stored.copy ?? { ok: true as const, etag: '"v1"' }),
    ),
    presignDownload: vi.fn(() => Promise.resolve('https://storage.test/get')),
    deleteObject: vi.fn(() => Promise.resolve()),
  } satisfies PhotoStore;
  return { photos: new ExpertPhotos(store, silentLog), store };
}

function field(code: string) {
  return { code: 'invalid', status: 400, fields: [{ path: 'photoKey', code }] };
}

describe('ExpertPhotos.adopt', () => {
  it('keeps a key already in the expert’s folder without touching storage', async () => {
    const { photos, store } = setup();
    await expect(photos.adopt(OWN, EXPERT)).resolves.toBe(OWN);
    expect(store.headObject).not.toHaveBeenCalled();
    expect(store.copyObject).not.toHaveBeenCalled();
  });

  it('copies a checked staged photo server-side into a fresh key of the expert’s folder', async () => {
    const { photos, store } = setup();
    const key = await photos.adopt(STAGED, EXPERT);
    expect(key).toMatch(new RegExp(`^experts/photos/${EXPERT}/[0-9a-f-]{36}$`));
    expect(store.copyObject).toHaveBeenCalledWith(STAGED, key, {
      overwrite: false,
      sourceEtag: '"v1"',
    });
    // The staged original is removed by the caller once the row points at the copy.
    expect(store.deleteObject).not.toHaveBeenCalled();
    expect(store.presignObjectUpload).not.toHaveBeenCalled();
  });

  it('refuses what is missing, not an image, or not the image it claims to be', async () => {
    await expect(setup({ head: null }).photos.adopt(STAGED, EXPERT)).rejects.toMatchObject(
      field('upload_incomplete'),
    );
    await expect(
      setup({ head: { contentType: 'text/html' } }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject(field('unsupported'));
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    await expect(setup({ bytes: svg }).photos.adopt(STAGED, EXPERT)).rejects.toMatchObject(
      field('unsupported'),
    );
    await expect(
      setup({ head: { contentType: 'image/jpeg' } }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject(field('unsupported'));
  });

  it('refuses photos over the byte or dimension caps', async () => {
    await expect(
      setup({ head: { size: 5 * 1024 * 1024 + 1 } }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject(field('too_big'));
    await expect(
      setup({ bytes: pngHeader(20_000, 300) }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject(field('too_big'));
    const { photos, store } = setup({ bytes: pngHeader(8192, 8192) });
    await expect(photos.adopt(STAGED, EXPERT)).resolves.toMatch(/^experts\/photos\//);
    expect(store.copyObject).toHaveBeenCalledOnce();
  });

  it('refuses a copy whose source vanished or changed after the check', async () => {
    await expect(
      setup({ copy: { ok: false, reason: 'source_missing' } }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject(field('upload_incomplete'));
    await expect(
      setup({ copy: { ok: false, reason: 'source_changed' } }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject({ code: 'conflict', status: 409 });
  });

  it('answers 503 when storage fails', async () => {
    await expect(
      setup({ copy: new Error('socket hang up') }).photos.adopt(STAGED, EXPERT),
    ).rejects.toMatchObject({ code: 'service_unavailable', status: 503 });
    const { photos, store } = setup();
    store.headObject.mockRejectedValueOnce(new Error('timeout'));
    await expect(photos.adopt(STAGED, EXPERT)).rejects.toMatchObject({
      code: 'service_unavailable',
    });
  });
});

describe('ExpertPhotos.verify', () => {
  it('accepts an uploaded photo in a slot the expert may use', async () => {
    await expect(setup().photos.verify(OWN, EXPERT)).resolves.toBeUndefined();
    await expect(setup().photos.verify(STAGED, null)).resolves.toBeUndefined();
  });

  it('refuses another expert’s slot and bytes that are no photo', async () => {
    const other = OWN.replace(EXPERT, '66666666-6666-4666-8666-666666666666');
    await expect(setup().photos.verify(other, EXPERT)).rejects.toMatchObject(field('invalid_key'));
    await expect(
      setup({ bytes: Buffer.from('%PDF-1.7') }).photos.verify(OWN, EXPERT),
    ).rejects.toMatchObject(field('unsupported'));
  });
});

describe('isStagedPhoto', () => {
  it('recognises only the staging folder', () => {
    expect(isStagedPhoto(STAGED)).toBe(true);
    expect(isStagedPhoto(OWN)).toBe(false);
    expect(isStagedPhoto('experts/photos/newer/x')).toBe(false);
  });
});
