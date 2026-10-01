import { describe, expect, it } from 'vitest';

import { scriptedStore } from '../__fixtures__/s3.js';

const PDF_TYPE = 'application/pdf';

function never(): never {
  throw new Error('presigning must not send a request');
}

function signedHeaders(url: URL): string[] {
  return (url.searchParams.get('X-Amz-SignedHeaders') ?? '').split(';');
}

describe('presignUpload', () => {
  it('signs content-length and content-type into a PUT on the upload key', async () => {
    const { store, requests } = scriptedStore(never);
    const result = await store.presignUpload({
      organizationId: 'org_2abcDEF',
      documentId: '0b9f6c1e-3f7a-4d7e-9c1a-2f2d3e4f5a6b',
      contentType: PDF_TYPE,
      contentLength: 1_234_567,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const url = new URL(result.upload.url);
    expect(url.origin).toBe('http://localhost:9000');
    expect(url.pathname).toBe(
      '/pintell-documents/uploads/org_2abcDEF/0b9f6c1e-3f7a-4d7e-9c1a-2f2d3e4f5a6b',
    );
    expect(signedHeaders(url)).toEqual(['content-length', 'content-type', 'host']);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(url.searchParams.get('X-Amz-Credential')).toMatch(
      /^test-access-key\/\d{8}\/auto\/s3\/aws4_request$/,
    );
    // No flexible-checksum parameters: they would sign the checksum of an empty body.
    expect(
      [...url.searchParams.keys()].filter((key) => key.toLowerCase().includes('checksum')),
    ).toEqual([]);
    expect(result.upload).toMatchObject({
      method: 'PUT',
      key: 'uploads/org_2abcDEF/0b9f6c1e-3f7a-4d7e-9c1a-2f2d3e4f5a6b',
      headers: { 'content-type': PDF_TYPE, 'content-length': '1234567' },
    });
    expect(result.upload.expiresAt.getTime()).toBeGreaterThan(Date.now() + 590_000);
    expect(requests).toEqual([]);
  });

  it('gives different sizes different signatures', async () => {
    const { store } = scriptedStore(never);
    const base = { organizationId: 'org_1', documentId: 'doc_1', contentType: PDF_TYPE };
    const small = await store.presignUpload({ ...base, contentLength: 100 });
    const large = await store.presignUpload({ ...base, contentLength: 101 });
    const signature = (result: typeof small): string | null =>
      result.ok ? new URL(result.upload.url).searchParams.get('X-Amz-Signature') : null;

    expect(signature(small)).not.toBeNull();
    expect(signature(small)).not.toBe(signature(large));
  });

  it('refuses oversize, empty and unsupported uploads before signing', async () => {
    const { store } = scriptedStore(never);
    const base = { organizationId: 'org_1', documentId: 'doc_1' };

    expect(
      await store.presignUpload({
        ...base,
        contentType: PDF_TYPE,
        contentLength: 61 * 1024 * 1024,
      }),
    ).toMatchObject({
      ok: false,
      code: 'document_too_large',
    });
    expect(
      await store.presignUpload({ ...base, contentType: PDF_TYPE, contentLength: 0 }),
    ).toMatchObject({ ok: false, code: 'invalid' });
    expect(
      await store.presignUpload({ ...base, contentType: 'text/html', contentLength: 10 }),
    ).toMatchObject({
      ok: false,
      code: 'unsupported_document',
    });
  });

  it('refuses ids that could escape the upload prefix', async () => {
    const { store } = scriptedStore(never);
    await expect(
      store.presignUpload({
        organizationId: '../other',
        documentId: 'doc',
        contentType: PDF_TYPE,
        contentLength: 1,
      }),
    ).rejects.toThrow(RangeError);
  });
});

describe('presignDownload', () => {
  const key = `documents/ab/${'ab'.repeat(32)}.pdf`;

  it('returns a short-lived GET that opens inline under a safe name', async () => {
    const { store } = scriptedStore(never);
    const url = new URL(
      await store.presignDownload(key, {
        filename: '../../ToR "final"\u202egpj.pdf',
        contentType: PDF_TYPE,
      }),
    );

    expect(url.pathname).toBe(`/pintell-documents/${key}`);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-disposition')).toBe(
      `inline; filename="ToR _final_gpj.pdf"; filename*=UTF-8''ToR%20_final_gpj.pdf`,
    );
    expect(url.searchParams.get('response-content-type')).toBe(PDF_TYPE);
  });

  it('keeps a non-ASCII name exact in filename* and readable in the fallback', async () => {
    const { store } = scriptedStore(never);
    const url = new URL(await store.presignDownload(key, { filename: 'Техзадание.pdf' }));
    expect(url.searchParams.get('response-content-disposition')).toBe(
      `inline; filename="__________.pdf"; filename*=UTF-8''${encodeURIComponent('Техзадание.pdf')}`,
    );
  });

  it('serves stored HTML and SVG as plain text', async () => {
    const { store } = scriptedStore(never);
    const html = new URL(
      await store.presignDownload(`documents/cd/${'cd'.repeat(32)}.html`, {
        filename: 'page.html',
      }),
    );
    const svg = new URL(
      await store.presignDownload(key, { filename: 'x.svg', contentType: 'image/svg+xml' }),
    );

    expect(html.searchParams.get('response-content-type')).toBe('text/plain; charset=utf-8');
    expect(svg.searchParams.get('response-content-type')).toBe('text/plain; charset=utf-8');
  });

  it('bounds the expiry', async () => {
    const { store } = scriptedStore(never);
    await expect(
      store.presignDownload(key, { filename: 'a.pdf', expiresInSeconds: 86_400 }),
    ).rejects.toThrow(RangeError);
    const url = new URL(
      await store.presignDownload(key, { filename: 'a.pdf', expiresInSeconds: 60 }),
    );
    expect(url.searchParams.get('X-Amz-Expires')).toBe('60');
  });
});
