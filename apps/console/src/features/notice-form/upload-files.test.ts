import type { DocumentState, UploadTicket } from '@pintell/contracts';
import { describe, expect, it, vi } from 'vitest';

import type { NoticeFormApi } from './api-context';
import type { PendingFile } from './draft';
import { fakeNoticeFormApi } from './testing';
import { checkUploadFile, uploadFiles } from './upload-files';

type Notices = NoticeFormApi['notices'];

const PDF = 'application/pdf';

function pending(name: string, type: string, size = 2048): PendingFile {
  return { key: name, file: new File(['x'.repeat(size)], name, { type }), kind: 'tor' };
}

function ticket(documentId: string): UploadTicket {
  return {
    documentId,
    uploadUrl: `https://storage.example.org/${documentId}`,
    method: 'PUT',
    headers: { 'content-type': PDF },
    expiresAt: '2026-09-27T12:00:00.000Z',
  };
}

function documentState(id: string): DocumentState {
  return {
    id,
    kind: 'tor',
    origin: 'uploaded',
    status: 'pending',
    stage: 'queued',
    filename: 'tor.pdf',
    title: null,
    url: null,
    format: 'pdf',
    sizeBytes: 2048,
    pageCount: null,
    textChars: null,
    hasTextLayer: null,
    noTextReason: null,
    textSource: null,
    attempts: 0,
    error: null,
    extraction: null,
    createdAt: '2026-09-27T12:00:00.000Z',
    updatedAt: '2026-09-27T12:00:00.000Z',
    fetchedAt: null,
  };
}

describe('checkUploadFile', () => {
  it('takes the type from the extension when the browser gives none', () => {
    expect(checkUploadFile({ name: 'tor.docx', type: '', size: 10 })).toEqual({
      ok: true,
      filename: 'tor.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 10,
    });
    expect(checkUploadFile({ name: 'notes.md', type: '', size: 10 })).toMatchObject({
      ok: true,
      contentType: 'text/plain',
    });
  });

  it('refuses unread types, empty files and files over the limit', () => {
    expect(checkUploadFile({ name: 'photo.png', type: 'image/png', size: 10 })).toEqual({
      ok: false,
      reason: 'wrongType',
    });
    expect(checkUploadFile({ name: 'tor.pdf', type: PDF, size: 0 })).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(checkUploadFile({ name: 'tor.pdf', type: PDF, size: 61 * 1024 * 1024 })).toEqual({
      ok: false,
      reason: 'tooLarge',
    });
  });
});

describe('uploadFiles', () => {
  it('asks for a ticket, sends the bytes, completes, and reports a failed file by name', async () => {
    const upload = vi.fn<Notices['upload']>((_, body) =>
      Promise.resolve(ticket(body.filename === 'tor.pdf' ? 'doc-1' : 'doc-2')),
    );
    const completeUpload = vi.fn<Notices['completeUpload']>((_, documentId) =>
      documentId === 'doc-2'
        ? Promise.reject(new Error('complete failed'))
        : Promise.resolve(documentState(documentId)),
    );
    const putFile = vi.fn<NoticeFormApi['putFile']>(() => Promise.resolve());
    const api = fakeNoticeFormApi({ notices: { upload, completeUpload }, putFile });
    const files = [pending('tor.pdf', PDF), pending('annex.pdf', PDF)];
    const seen: number[] = [];

    const failed = await uploadFiles(api, 'MAN-1', files, (index) => {
      seen.push(index);
    });

    expect(seen).toEqual([0, 1]);
    expect(upload).toHaveBeenNthCalledWith(1, 'MAN-1', {
      filename: 'tor.pdf',
      contentType: PDF,
      sizeBytes: 2048,
      kind: 'tor',
    });
    expect(putFile).toHaveBeenCalledWith(ticket('doc-1'), files[0]?.file);
    expect(completeUpload).toHaveBeenCalledWith('MAN-1', 'doc-1');
    expect(failed).toHaveLength(1);
    expect(failed[0]?.name).toBe('annex.pdf');
    expect(failed[0]?.error?.message).toBe('complete failed');
  });
});
