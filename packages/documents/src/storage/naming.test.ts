import { describe, expect, it } from 'vitest';

import { TEST_STORAGE } from '../__fixtures__/s3.js';
import { assertStorageConfig } from './config.js';
import { contentDisposition, sanitizeFilename } from './filename.js';
import { contentKey, expertPhotoKey, isExpertPhotoKeyFor, uploadKey } from './keys.js';
import { checkUploadRequest, contentTypeForFilename } from './uploads.js';

const SHA = 'ab'.repeat(32);

describe('sanitizeFilename', () => {
  it.each([
    ['../../etc/passwd', 'passwd'],
    ['C:\\Users\\vendor\\ToR.pdf', 'ToR.pdf'],
    ['report\u0000\u0007.pdf', 'report.pdf'],
    ['invoice\u202efdp.exe', 'invoicefdp.exe'],
    ['  .hidden  ', 'hidden'],
    ['name.  ', 'name'],
    ['say "hi".txt', 'say _hi_.txt'],
    ['tab\tand\nnewline.md', 'tabandnewline.md'],
    ['', 'document'],
    ['...', 'document'],
  ])('%j → %j', (raw, expected) => {
    expect(sanitizeFilename(raw)).toBe(expected);
  });

  it('shortens long names but keeps the extension and whole characters', () => {
    const name = sanitizeFilename(`${'Техзадание '.repeat(40)}😀😀.docx`);
    expect(name.endsWith('.docx')).toBe(true);
    expect(Array.from(new Intl.Segmenter().segment(name))).toHaveLength(180);
  });
});

describe('contentDisposition', () => {
  it('pairs an ASCII fallback with the exact UTF-8 name', () => {
    expect(contentDisposition("Bid (final)*'.pdf", 'attachment')).toBe(
      `attachment; filename="Bid (final)*'.pdf"; filename*=UTF-8''Bid%20%28final%29%2A%27.pdf`,
    );
  });
});

describe('keys', () => {
  it('addresses content by hash with a two-character prefix', () => {
    expect(contentKey(SHA, '.pdf')).toBe(`documents/ab/${SHA}.pdf`);
    expect(contentKey(SHA, '')).toBe(`documents/ab/${SHA}`);
  });

  it('refuses malformed hashes and suffixes', () => {
    expect(() => contentKey('ABC', '.pdf')).toThrow(RangeError);
    expect(() => contentKey(SHA, '.PDF')).toThrow(RangeError);
    expect(() => contentKey(SHA, '/x')).toThrow(RangeError);
  });

  it('scopes uploads by organization', () => {
    expect(uploadKey('org_2abc', 'b3f1')).toBe('uploads/org_2abc/b3f1');
    expect(() => uploadKey('org/..', 'x')).toThrow(RangeError);
  });
});

describe('upload rules', () => {
  it('derives the type from the extension, not the browser', () => {
    expect(contentTypeForFilename('ToR.PDF')).toBe('application/pdf');
    expect(contentTypeForFilename('notes.md')).toBe('text/markdown');
    expect(contentTypeForFilename('matrix.xlsx')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(contentTypeForFilename('tor.exe')).toBeNull();
    expect(contentTypeForFilename('tor.doc')).toBeNull();
    expect(contentTypeForFilename('README')).toBeNull();
  });

  it('refuses what could never yield text, with a contract error code', () => {
    expect(checkUploadRequest('application/pdf', 0)).toMatchObject({ ok: false, code: 'invalid' });
    expect(checkUploadRequest('application/pdf', 60 * 1024 * 1024 + 1)).toMatchObject({
      ok: false,
      code: 'document_too_large',
    });
    expect(checkUploadRequest('application/x-msdownload', 10)).toMatchObject({
      ok: false,
      code: 'unsupported_document',
    });
    expect(checkUploadRequest('text/plain', 10)).toEqual({ ok: true });
  });
});

describe('assertStorageConfig', () => {
  it('accepts a working configuration and rejects broken ones', () => {
    expect(() => {
      assertStorageConfig(TEST_STORAGE);
    }).not.toThrow();
    expect(() => {
      assertStorageConfig({ ...TEST_STORAGE, endpoint: 'ftp://x' });
    }).toThrow(RangeError);
    expect(() => {
      assertStorageConfig({ ...TEST_STORAGE, bucket: 'Bad_Bucket' });
    }).toThrow(RangeError);
    expect(() => {
      assertStorageConfig({ ...TEST_STORAGE, secretAccessKey: '' });
    }).toThrow(RangeError);
  });
});

describe('expert photo keys', () => {
  const expert = '0b6f7e2a-3c4d-4e5f-8a9b-0c1d2e3f4a5b';
  const photo = '1c2d3e4f-5a6b-4c7d-8e9f-a0b1c2d3e4f5';

  const own = `experts/photos/${expert}/${photo}`;
  const fresh = `experts/photos/new/${photo}`;

  it('builds keys under the expert or the new-photo scope', () => {
    expect(expertPhotoKey(expert, photo)).toBe(own);
    expect(expertPhotoKey('new', photo)).toBe(fresh);
    expect(() => expertPhotoKey('../x', photo)).toThrow(RangeError);
  });

  it("accepts only the expert's own or a new slot", () => {
    expect(isExpertPhotoKeyFor(fresh, null)).toBe(true);
    expect(isExpertPhotoKeyFor(own, expert)).toBe(true);
    expect(isExpertPhotoKeyFor(own, null)).toBe(false);
    expect(isExpertPhotoKeyFor(`uploads/org_1/${photo}`, expert)).toBe(false);
    expect(isExpertPhotoKeyFor(`${fresh}/x`, null)).toBe(false);
  });
});
