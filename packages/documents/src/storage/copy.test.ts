import { describe, expect, it } from 'vitest';

import { type RecordedRequest, S3_ERROR, scriptedStore } from '../__fixtures__/s3.js';

const SOURCE = 'experts/photos/new/77777777-7777-4777-8777-777777777777';
const TARGET =
  'experts/photos/55555555-5555-4555-8555-555555555555/88888888-8888-4888-8888-888888888888';
const COPIED = `<?xml version="1.0" encoding="UTF-8"?><CopyObjectResult><ETag>"copied"</ETag><LastModified>2026-09-24T10:00:00.000Z</LastModified></CopyObjectResult>`;

const copied = () => ({ statusCode: 200, body: COPIED });

describe('ObjectStore.copyObject', () => {
  it('copies server-side within the bucket, keeping the metadata', async () => {
    const { store, requests } = scriptedStore(copied);

    await expect(store.copyObject(SOURCE, TARGET, { overwrite: true })).resolves.toEqual({
      ok: true,
      etag: '"copied"',
    });
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      `PUT /pintell-documents/${TARGET}`,
    ]);
    expect(requests[0]?.headers).toMatchObject({
      'x-amz-copy-source': `pintell-documents/${SOURCE}`,
      'x-amz-metadata-directive': 'COPY',
    });
    expect(requests[0]?.headers).not.toHaveProperty('if-none-match');
    expect(requests[0]?.headers).not.toHaveProperty('x-amz-copy-source-if-match');
  });

  it('makes both conditions explicit: never replace the target, only the inspected source', async () => {
    const { store, requests } = scriptedStore(copied);

    await store.copyObject(SOURCE, TARGET, { overwrite: false, sourceEtag: '"inspected"' });

    expect(requests[0]?.headers).toMatchObject({
      'if-none-match': '*',
      'x-amz-copy-source-if-match': '"inspected"',
    });
  });

  it('URL-encodes the source key segment by segment', async () => {
    const { store, requests } = scriptedStore(copied);
    await store.copyObject('uploads/org 1/a+b', 'uploads/org_1/copy', { overwrite: true });
    expect(requests[0]?.headers['x-amz-copy-source']).toBe(
      'pintell-documents/uploads/org%201/a%2Bb',
    );
  });

  it('reports a missing source', async () => {
    const { store } = scriptedStore(() => ({ statusCode: 404, body: S3_ERROR('NoSuchKey') }));
    await expect(store.copyObject(SOURCE, TARGET, { overwrite: true })).resolves.toEqual({
      ok: false,
      reason: 'source_missing',
    });
  });

  it('names which precondition failed', async () => {
    const refused = () => ({ statusCode: 412, body: S3_ERROR('PreconditionFailed') });

    await expect(
      scriptedStore(refused).store.copyObject(SOURCE, TARGET, {
        overwrite: true,
        sourceEtag: '"old"',
      }),
    ).resolves.toEqual({ ok: false, reason: 'source_changed' });
    await expect(
      scriptedStore(refused).store.copyObject(SOURCE, TARGET, { overwrite: false }),
    ).resolves.toEqual({ ok: false, reason: 'target_exists' });
  });

  it('asks the target when both conditions were sent', async () => {
    const answer = (targetExists: boolean) => (request: RecordedRequest) =>
      request.method === 'HEAD'
        ? { statusCode: targetExists ? 200 : 404 }
        : { statusCode: 412, body: S3_ERROR('PreconditionFailed') };
    const options = { overwrite: false, sourceEtag: '"old"' };

    const present = scriptedStore(answer(true));
    await expect(present.store.copyObject(SOURCE, TARGET, options)).resolves.toEqual({
      ok: false,
      reason: 'target_exists',
    });
    expect(present.requests.map((request) => request.method)).toEqual(['PUT', 'HEAD']);
    await expect(
      scriptedStore(answer(false)).store.copyObject(SOURCE, TARGET, options),
    ).resolves.toEqual({ ok: false, reason: 'source_changed' });
  });

  it('surfaces other failures and refuses a copy onto itself', async () => {
    const { store } = scriptedStore(() => ({ statusCode: 403, body: S3_ERROR('AccessDenied') }));
    await expect(store.copyObject(SOURCE, TARGET, { overwrite: true })).rejects.toThrow();
    const missingBucket = scriptedStore(() => ({
      statusCode: 404,
      body: S3_ERROR('NoSuchBucket'),
    }));
    await expect(
      missingBucket.store.copyObject(SOURCE, TARGET, { overwrite: true }),
    ).rejects.toThrow();
    await expect(store.copyObject(SOURCE, SOURCE, { overwrite: true })).rejects.toThrow(RangeError);
  });
});
