import type { EvidenceDocument, EvidenceUploadTicket } from '@pintell/contracts';
import { describe, expect, it, vi } from 'vitest';

import { UploadTransferError } from '@/lib/uploads/put-with-progress';

import {
  type EvidenceUploadDeps,
  type EvidenceUploadState,
  runEvidenceUpload,
} from './evidence-upload';

const TICKET: EvidenceUploadTicket = {
  documentId: 'ev_1',
  uploadUrl: 'https://storage.pintell.test/evidence/org_1/ev_1?signature=abc',
  method: 'PUT',
  headers: { 'content-type': 'application/pdf' },
  expiresAt: '2026-10-06T10:15:00Z',
};

const DOCUMENT: EvidenceDocument = {
  id: 'ev_1',
  evidenceType: 'completion_certificate',
  label: 'Bukhara water supply',
  filename: 'act.pdf',
  contentType: 'application/pdf',
  sizeBytes: 4,
  status: 'stored',
  issuedOn: '2024-03-01',
  createdAt: '2026-10-06T10:00:00Z',
};

function deps() {
  return {
    create: vi.fn<EvidenceUploadDeps['create']>().mockResolvedValue(TICKET),
    put: vi.fn<EvidenceUploadDeps['put']>((_ticket, body, onProgress) => {
      onProgress(body.size / 2, body.size);
      return Promise.resolve();
    }),
    complete: vi.fn<EvidenceUploadDeps['complete']>().mockResolvedValue(DOCUMENT),
  };
}

const PDF = new File(['%PDF'], 'act.pdf', { type: 'application/pdf' });

async function run(file: File, calls: EvidenceUploadDeps, signal = new AbortController().signal) {
  const states: EvidenceUploadState[] = [];
  const result = await runEvidenceUpload(
    {
      file,
      evidenceType: 'completion_certificate',
      label: ' Bukhara water supply ',
      issuedOn: '2024-03-01',
    },
    calls,
    (state) => {
      states.push(state);
    },
    signal,
  );
  return { result, states };
}

describe('evidence upload', () => {
  it('creates a ticket, sends the bytes with the ticket, then completes the document', async () => {
    const calls = deps();
    const { result, states } = await run(PDF, calls);
    expect(result).toEqual(DOCUMENT);
    expect(calls.create).toHaveBeenCalledWith(
      {
        evidenceType: 'completion_certificate',
        filename: 'act.pdf',
        contentType: 'application/pdf',
        sizeBytes: 4,
        label: 'Bukhara water supply',
        issuedOn: '2024-03-01',
      },
      expect.any(AbortSignal),
    );
    expect(calls.put.mock.calls[0]?.[0]).toBe(TICKET);
    expect(calls.complete).toHaveBeenCalledWith('ev_1', expect.any(AbortSignal));
    expect(states.map((state) => state.phase)).toEqual([
      'preparing',
      'uploading',
      'uploading',
      'completing',
      'done',
    ]);
    expect(states[2]).toEqual({ phase: 'uploading', percent: 50 });
  });

  it('refuses a file of the wrong type or size before any request', async () => {
    const calls = deps();
    const zip = new File(['PK'], 'archive.zip', { type: 'application/zip' });
    expect((await run(zip, calls)).states).toEqual([
      { phase: 'failed', failure: { kind: 'file', problem: 'unsupported_type' } },
    ]);
    const huge = new File(['x'], 'scan.pdf', { type: 'application/pdf' });
    Object.defineProperty(huge, 'size', { value: 21 * 1024 * 1024 });
    expect((await run(huge, calls)).states).toEqual([
      { phase: 'failed', failure: { kind: 'file', problem: 'too_large' } },
    ]);
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('reads a Word file by its extension when the browser gives no type', async () => {
    const calls = deps();
    await run(new File(['PK'], 'charter.docx', { type: '' }), calls);
    expect(calls.create.mock.calls[0]?.[0].contentType).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
  });

  it('reports a refused transfer, and says nothing once cancelled', async () => {
    const refused = deps();
    refused.put.mockRejectedValue(new UploadTransferError(403));
    const { result, states } = await run(PDF, refused);
    expect(result).toBeNull();
    expect(states.at(-1)).toEqual({ phase: 'failed', failure: { kind: 'transfer' } });
    expect(refused.complete).not.toHaveBeenCalled();

    const controller = new AbortController();
    const cancelled = deps();
    cancelled.put.mockImplementation(() => {
      controller.abort();
      return Promise.reject(new DOMException('The upload was cancelled', 'AbortError'));
    });
    const aborted = await run(PDF, cancelled, controller.signal);
    expect(aborted.result).toBeNull();
    expect(aborted.states.some((state) => state.phase === 'failed')).toBe(false);
  });
});
