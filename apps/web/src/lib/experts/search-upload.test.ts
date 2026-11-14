import type { ExpertSearch, ExpertSearchTicket } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { UploadTransferError } from '@/lib/uploads/put-with-progress';

import {
  checkSearchFile,
  runSearchUpload,
  type SearchUploadDeps,
  type SearchUploadState,
} from './search-upload';

const TICKET: ExpertSearchTicket = {
  searchId: 'es_1',
  documentId: 'doc_1',
  uploadUrl: 'https://storage.pintell.test/uploads/org_1/doc_1?signature=abc',
  method: 'PUT',
  headers: { 'content-type': 'application/pdf' },
  expiresAt: '2026-11-14T10:10:00Z',
};

const SEARCH: ExpertSearch = {
  id: 'es_1',
  title: 'RFP',
  filename: 'RFP.pdf',
  state: 'processing',
  failureCode: null,
  positionsFound: 0,
  createdAt: '2026-11-14T10:00:00Z',
};

function pdf(name = 'RFP.pdf', size = 4): File {
  return new File([new Uint8Array(size)], name, { type: 'application/pdf' });
}

function deps(overrides: Partial<SearchUploadDeps> = {}): SearchUploadDeps {
  return {
    create: () => Promise.resolve(TICKET),
    put: (_ticket, body, onProgress) => {
      onProgress(body.size / 2, body.size);
      onProgress(body.size, body.size);
      return Promise.resolve();
    },
    complete: () => Promise.resolve(SEARCH),
    ...overrides,
  };
}

async function run(file: File, given: SearchUploadDeps) {
  const states: SearchUploadState[] = [];
  const result = await runSearchUpload(
    file,
    given,
    (state) => states.push(state),
    new AbortController().signal,
  );
  return { result, states };
}

describe('checkSearchFile', () => {
  it('declares a Word file by its extension when the browser reports no type', () => {
    expect(checkSearchFile({ name: 'TOR.docx', type: '', size: 10 })).toEqual({
      ok: true,
      body: {
        filename: 'TOR.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: 10,
      },
    });
  });

  it('refuses what a search cannot read before any request', () => {
    expect(checkSearchFile({ name: 'a.pdf', type: 'application/pdf', size: 0 })).toEqual({
      ok: false,
      problem: 'empty',
    });
    expect(
      checkSearchFile({ name: 'a.pdf', type: 'application/pdf', size: 26 * 1024 * 1024 }),
    ).toEqual({ ok: false, problem: 'too_large' });
    // A spreadsheet is a tender upload, not a tender document to read positions from.
    expect(checkSearchFile({ name: 'staff.xlsx', type: '', size: 10 })).toEqual({
      ok: false,
      problem: 'unsupported_type',
    });
  });
});

describe('runSearchUpload', () => {
  it('opens the search, sends the bytes, completes, and returns the search to watch', async () => {
    const calls: string[] = [];
    const { result, states } = await run(
      pdf(),
      deps({
        create: (body) => {
          calls.push(`create:${body.filename}:${body.contentType}:${String(body.sizeBytes)}`);
          return Promise.resolve(TICKET);
        },
        complete: (searchId) => {
          calls.push(`complete:${searchId}`);
          return Promise.resolve(SEARCH);
        },
      }),
    );
    expect(result).toBe('es_1');
    expect(calls).toEqual(['create:RFP.pdf:application/pdf:4', 'complete:es_1']);
    expect(states.map((state) => state.phase)).toEqual([
      'preparing',
      'uploading',
      'uploading',
      'uploading',
      'completing',
      'done',
    ]);
    expect(states.at(-1)).toEqual({ phase: 'done', searchId: 'es_1' });
  });

  it('reports a file problem without asking the API for anything', async () => {
    let asked = false;
    const { result, states } = await run(
      new File([], 'empty.pdf', { type: 'application/pdf' }),
      deps({
        create: () => {
          asked = true;
          return Promise.resolve(TICKET);
        },
      }),
    );
    expect(result).toBeNull();
    expect(asked).toBe(false);
    expect(states).toEqual([{ phase: 'failed', failure: { kind: 'file', problem: 'empty' } }]);
  });

  it('tells a refused transfer from a failed API call', async () => {
    const transfer = await run(
      pdf(),
      deps({ put: () => Promise.reject(new UploadTransferError(403)) }),
    );
    expect(transfer.states.at(-1)).toEqual({ phase: 'failed', failure: { kind: 'transfer' } });
    const failure = new Error('quota');
    const request = await run(pdf(), deps({ complete: () => Promise.reject(failure) }));
    expect(request.states.at(-1)).toEqual({
      phase: 'failed',
      failure: { kind: 'request', error: failure },
    });
  });

  it('stops silently when the member leaves', async () => {
    const controller = new AbortController();
    const states: SearchUploadState[] = [];
    const result = await runSearchUpload(
      pdf(),
      deps({
        put: () => {
          controller.abort();
          return Promise.reject(new DOMException('Cancelled', 'AbortError'));
        },
      }),
      (state) => states.push(state),
      controller.signal,
    );
    expect(result).toBeNull();
    expect(states.map((state) => state.phase)).toEqual(['preparing', 'uploading']);
  });
});
