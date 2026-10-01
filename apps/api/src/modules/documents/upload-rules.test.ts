import { describe, expect, it } from 'vitest';

import { acceptUpload, OPERATOR_UPLOAD_POLICY } from './upload-rules.js';

const MB = 1024 * 1024;

describe('acceptUpload', () => {
  it('holds vendors to 25 MB and refuses web pages', () => {
    const pdf = {
      filename: 'tor.pdf',
      contentType: 'application/pdf' as const,
      kind: 'tor' as const,
    };
    expect(acceptUpload({ ...pdf, sizeBytes: 25 * MB })).toEqual({
      filename: 'tor.pdf',
      format: 'pdf',
    });
    expect(() => acceptUpload({ ...pdf, sizeBytes: 25 * MB + 1 })).toThrow(
      expect.objectContaining({ code: 'document_too_large' }),
    );
    expect(() =>
      acceptUpload({
        filename: 'page.html',
        contentType: 'text/html',
        sizeBytes: 10,
        kind: 'other',
      }),
    ).toThrow(expect.objectContaining({ code: 'unsupported_document' }));
  });

  it('lets operators upload up to the contract ceiling, saved pages included', () => {
    expect(
      acceptUpload(
        {
          filename: 'bidding.pdf',
          contentType: 'application/pdf',
          sizeBytes: 60 * MB,
          kind: 'bidding',
        },
        OPERATOR_UPLOAD_POLICY,
      ).format,
    ).toBe('pdf');
    expect(
      acceptUpload(
        { filename: 'notice.htm', contentType: 'text/html', sizeBytes: 10, kind: 'notice' },
        OPERATOR_UPLOAD_POLICY,
      ).format,
    ).toBe('html');
    expect(() =>
      acceptUpload(
        { filename: 'notice.exe', contentType: 'text/html', sizeBytes: 10, kind: 'notice' },
        OPERATOR_UPLOAD_POLICY,
      ),
    ).toThrow(expect.objectContaining({ code: 'unsupported_document' }));
  });
});
