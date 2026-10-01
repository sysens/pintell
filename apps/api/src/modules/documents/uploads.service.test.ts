import { uploadTicketSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { OWN_ORG, UPLOAD_ID } from './testing/fakes.js';
import { actor, pdf, setUp } from './testing/upload-fakes.js';

describe('POST /v1/tenders/:id/uploads', () => {
  it('refuses what the extractors cannot read, or too much of it, before signing anything', async () => {
    const { service, presigned } = await setUp();
    await expect(
      service.create(actor, 'OP1', { ...pdf, sizeBytes: 26 * 1024 * 1024 }),
    ).rejects.toMatchObject({
      code: 'document_too_large',
      status: 413,
    });
    await expect(
      service.create(actor, 'OP1', { ...pdf, filename: 'page.html', contentType: 'text/html' }),
    ).rejects.toMatchObject({ code: 'unsupported_document' });
    await expect(
      service.create(actor, 'OP1', { ...pdf, filename: 'setup.exe' }),
    ).rejects.toMatchObject({
      code: 'unsupported_document',
    });
    expect(presigned).toEqual([]);
  });

  it('accepts Markdown and plain text declared as text/plain', async () => {
    const { service } = await setUp();
    const ticket = await service.create(actor, 'OP1', {
      ...pdf,
      filename: 'notes.md',
      contentType: 'text/plain',
    });
    expect(ticket.method).toBe('PUT');
  });

  it('records an owned row, its Permify owner and an audit entry, then returns the signed PUT', async () => {
    const { service, uploads, tuples, audits, presigned } = await setUp();
    const ticket = await service.create(actor, 'OP1', pdf);
    expect(uploadTicketSchema.parse(ticket)).toEqual(ticket);
    expect(presigned[0]).toMatchObject({
      organizationId: OWN_ORG,
      contentLength: 2048,
      contentType: 'application/pdf',
    });
    expect(uploads.files[0]).toMatchObject({
      documentId: ticket.documentId,
      organizationId: OWN_ORG,
      format: 'pdf',
    });
    expect(tuples).toContainEqual({
      entity: { type: 'document', id: ticket.documentId },
      relation: 'owner',
      subject: { type: 'organization', id: OWN_ORG },
    });
    expect(audits.map((entry) => entry.action)).toEqual(['document.upload_create']);
    expect(ticket.headers).toEqual({ 'content-type': 'application/pdf', 'content-length': '2048' });
  });

  it('answers 404 for an unknown tender', async () => {
    const { service } = await setUp();
    await expect(service.create(actor, 'OP404', pdf)).rejects.toMatchObject({ status: 404 });
  });
});

describe('POST /v1/tenders/:id/uploads/:documentId/complete', () => {
  it('queues processing once the object matches what was signed', async () => {
    const { service, uploads, jobs, audits } = await setUp();
    uploads.status.set(UPLOAD_ID, 'awaiting_upload');
    const state = await service.complete(actor, 'OP1', UPLOAD_ID);
    expect(state).toMatchObject({ status: 'pending', stage: 'queued' });
    expect(jobs).toEqual([
      {
        name: 'process-upload',
        input: { documentId: UPLOAD_ID, organizationId: OWN_ORG, noticeId: 'OP1' },
      },
    ]);
    expect(audits.map((entry) => entry.action)).toEqual(['document.upload_complete']);
  });

  it('re-queues on a repeated call, so a queue outage heals on retry', async () => {
    const { service, uploads, jobs } = await setUp({ ok: false, reason: 'missing' });
    uploads.status.set(UPLOAD_ID, 'pending');
    await service.complete(actor, 'OP1', UPLOAD_ID);
    expect(jobs.map((job) => job.name)).toEqual(['process-upload']);
  });

  it('answers 409 while the bytes have not landed, and queues nothing', async () => {
    const { service, uploads, jobs } = await setUp({ ok: false, reason: 'missing' });
    uploads.status.set(UPLOAD_ID, 'awaiting_upload');
    await expect(service.complete(actor, 'OP1', UPLOAD_ID)).rejects.toMatchObject({
      code: 'upload_incomplete',
      status: 409,
    });
    expect(jobs).toEqual([]);
  });

  it('rejects and deletes an object that is not what was declared', async () => {
    const { service, uploads, deleted } = await setUp({ ok: false, reason: 'size_mismatch' });
    uploads.status.set(UPLOAD_ID, 'awaiting_upload');
    await expect(service.complete(actor, 'OP1', UPLOAD_ID)).rejects.toMatchObject({
      code: 'document_rejected',
    });
    expect(uploads.status.get(UPLOAD_ID)).toBe('rejected');
    expect(deleted).toEqual([`uploads/${OWN_ORG}/${UPLOAD_ID}`]);
  });

  it('answers 404 for a document that is not this organization’s upload of this tender', async () => {
    const { service, uploads } = await setUp();
    uploads.status.set(UPLOAD_ID, 'awaiting_upload');
    await expect(service.complete(actor, 'OP2', UPLOAD_ID)).rejects.toMatchObject({ status: 404 });
    await expect(service.complete(actor, 'OP1', 'not-a-uuid')).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('POST /v1/tenders/:id/uploads/url', () => {
  it('refuses credentials in the link', async () => {
    const { service } = await setUp();
    await expect(
      service.submitUrl(actor, 'OP1', {
        url: 'https://user:secret@drive.example/tor',
        kind: 'tor',
      }),
    ).rejects.toMatchObject({ code: 'invalid', status: 400 });
  });

  it('records an owned row and hands the link to the worker’s fetcher', async () => {
    const { service, uploads, jobs, tuples } = await setUp();
    const state = await service.submitUrl(actor, 'OP1', {
      url: 'https://drive.example/tor',
      kind: 'tor',
    });
    expect(uploads.links[0]).toMatchObject({
      url: 'https://drive.example/tor',
      organizationId: OWN_ORG,
    });
    expect(tuples.some((tuple) => tuple.relation === 'owner')).toBe(true);
    expect(jobs).toEqual([{ name: 'fetch-document', input: { documentId: state.id } }]);
  });
});
