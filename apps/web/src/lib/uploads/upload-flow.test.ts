import type { DocumentStage, DocumentState, UploadTicket } from '@pintell/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { putWithProgress, UploadTransferError } from './put-with-progress';
import {
  INITIAL_UPLOAD,
  runFileUpload,
  uploadReducer,
  type UploadDeps,
  type UploadEvent,
  type UploadState,
} from './upload-flow';

const TICKET: UploadTicket = {
  documentId: 'doc_1',
  uploadUrl: 'https://storage.pintell.test/uploads/org_1/doc_1?signature=abc',
  method: 'PUT',
  headers: { 'Content-Type': 'application/pdf', 'Content-Length': '4', 'x-amz-checksum': 'k' },
  expiresAt: '2026-09-24T10:15:00Z',
};

function documentAt(stage: DocumentStage): DocumentState {
  return {
    id: 'doc_1',
    kind: 'tor',
    origin: 'uploaded',
    status: stage === 'failed' ? 'rejected' : 'fetched',
    stage,
    filename: 'tor.pdf',
    title: null,
    url: null,
    format: 'pdf',
    sizeBytes: 4,
    pageCount: 1,
    textChars: 120,
    hasTextLayer: true,
    noTextReason: null,
    textSource: null,
    attempts: 1,
    error: stage === 'failed' ? { code: 'unsupported_document', detail: null } : null,
    extraction: null,
    createdAt: '2026-09-24T10:00:00Z',
    updatedAt: '2026-09-24T10:00:00Z',
    fetchedAt: null,
  };
}

/** Runs a flow and records every state the reducer passes through. */
async function run(deps: UploadDeps, file: File): Promise<UploadState[]> {
  const states: UploadState[] = [];
  let state = INITIAL_UPLOAD;
  const emit = (event: UploadEvent): void => {
    state = uploadReducer(state, event);
    states.push(state);
  };
  await runFileUpload(file, 'tor', deps, emit, new AbortController().signal);
  return states;
}

function fakeDeps(stages: DocumentStage[]): UploadDeps {
  const polled = [...stages];
  return {
    createUpload: vi.fn(() => Promise.resolve(TICKET)),
    put: vi.fn(
      (_ticket: UploadTicket, _body: Blob, onProgress: (loaded: number, total: number) => void) => {
        onProgress(2, 4);
        onProgress(4, 4);
        return Promise.resolve();
      },
    ),
    completeUpload: vi.fn(() => Promise.resolve(documentAt('queued'))),
    submitUrl: vi.fn(() => Promise.resolve(documentAt('queued'))),
    getDocument: vi.fn(() => Promise.resolve(documentAt(polled.shift() ?? 'ready'))),
    wait: vi.fn(() => Promise.resolve()),
  };
}

const pdf = new File(['%PDF'], 'tor.pdf', { type: 'application/pdf' });

describe('upload flow', () => {
  it('goes preparing → uploading with progress → completing → processing → done', async () => {
    const deps = fakeDeps(['parsing', 'extracting', 'ready']);
    const states = await run(deps, pdf);
    expect(states.map((state) => state.phase)).toEqual([
      'preparing',
      'uploading',
      'uploading',
      'uploading',
      'completing',
      'processing',
      'processing',
      'processing',
      'done',
    ]);
    expect(states[2]).toEqual({ phase: 'uploading', loaded: 2, total: 4 });
    expect(deps.createUpload).toHaveBeenCalledWith(
      { filename: 'tor.pdf', contentType: 'application/pdf', sizeBytes: 4, kind: 'tor' },
      expect.any(AbortSignal),
    );
    expect(deps.getDocument).toHaveBeenCalledTimes(3);
  });

  it('ends failed with the document when processing fails', async () => {
    const states = await run(fakeDeps(['parsing', 'failed']), pdf);
    const last = states.at(-1);
    expect(last?.phase).toBe('failed');
    expect(
      last?.phase === 'failed' && last.failure.kind === 'document'
        ? last.failure.document.error?.code
        : null,
    ).toBe('unsupported_document');
  });

  it('ends failed with the request error when the transfer is refused', async () => {
    const deps = fakeDeps([]);
    deps.put = vi.fn(() => Promise.reject(new UploadTransferError(403)));
    const states = await run(deps, pdf);
    const last = states.at(-1);
    expect(
      last?.phase === 'failed' && last.failure.kind === 'request' ? last.failure.error : null,
    ).toBeInstanceOf(UploadTransferError);
    expect(deps.completeUpload).not.toHaveBeenCalled();
  });

  it('refuses an unsupported file before any request', async () => {
    const deps = fakeDeps([]);
    const states = await run(deps, new File(['x'], 'photo.png', { type: 'image/png' }));
    expect(states).toEqual([
      { phase: 'failed', failure: { kind: 'file', problem: 'unsupported_type' } },
    ]);
    expect(deps.createUpload).not.toHaveBeenCalled();
  });

  it('ignores events after it has settled', () => {
    const done = uploadReducer(INITIAL_UPLOAD, { type: 'status', document: documentAt('ready') });
    expect(uploadReducer(done, { type: 'progress', loaded: 1, total: 4 })).toBe(done);
  });
});

/** A scripted XMLHttpRequest: records what was sent and lets the test drive the events. */
class FakeRequest extends EventTarget {
  static last: FakeRequest | null = null;
  readonly upload = new EventTarget();
  readonly headers = new Map<string, string>();
  method = '';
  url = '';
  status = 0;
  body: Blob | null = null;

  constructor() {
    super();
    FakeRequest.last = this;
  }

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string): void {
    this.headers.set(name, value);
  }

  send(body: Blob): void {
    this.body = body;
  }

  abort(): void {
    this.dispatchEvent(new Event('abort'));
  }

  progress(loaded: number, total: number): void {
    const event = new Event('progress');
    Object.assign(event, { lengthComputable: true, loaded, total });
    this.upload.dispatchEvent(event);
  }

  finish(status: number): void {
    this.status = status;
    this.dispatchEvent(new Event('load'));
  }
}

describe('putWithProgress', () => {
  const original = globalThis.XMLHttpRequest;
  afterEach(() => {
    globalThis.XMLHttpRequest = original;
    FakeRequest.last = null;
  });

  function install(): void {
    Object.assign(globalThis, { XMLHttpRequest: FakeRequest });
  }

  it('sends the bytes with the ticket method and exactly its signed headers, reporting progress', async () => {
    install();
    const progress: [number, number][] = [];
    const sent = putWithProgress(TICKET, pdf, (loaded, total) => progress.push([loaded, total]));
    const request = FakeRequest.last;
    expect(request?.method).toBe('PUT');
    expect(request?.url).toBe(TICKET.uploadUrl);
    expect([...(request?.headers.entries() ?? [])]).toEqual([
      ['Content-Type', 'application/pdf'],
      ['x-amz-checksum', 'k'],
    ]);
    request?.progress(1, 4);
    request?.finish(200);
    await sent;
    expect(progress).toEqual([
      [1, 4],
      [4, 4],
    ]);
  });

  it('rejects with the storage status on a failed PUT', async () => {
    install();
    const sent = putWithProgress(TICKET, pdf, () => undefined);
    FakeRequest.last?.finish(403);
    await expect(sent).rejects.toMatchObject({ name: 'UploadTransferError', status: 403 });
  });

  it('aborts the transfer when the signal aborts', async () => {
    install();
    const controller = new AbortController();
    const sent = putWithProgress(TICKET, pdf, () => undefined, controller.signal);
    controller.abort();
    await expect(sent).rejects.toMatchObject({ name: 'AbortError' });
  });
});
