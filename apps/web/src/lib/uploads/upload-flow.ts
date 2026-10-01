import {
  ensureError,
  type DocumentState,
  type UploadContentType,
  type UploadKind,
  type UploadTicket,
} from '@pintell/contracts';

import { checkFile, type FileProblem } from './files';
import type { ProgressListener } from './put-with-progress';

/** Where one upload is. Every state names what the vendor is waiting for. */
export type UploadState =
  | { phase: 'preparing' }
  | { phase: 'uploading'; loaded: number; total: number }
  | { phase: 'completing' }
  | { phase: 'processing'; document: DocumentState }
  | { phase: 'done'; document: DocumentState }
  | { phase: 'failed'; failure: UploadFailure };

export type UploadFailure =
  | { kind: 'file'; problem: FileProblem }
  | { kind: 'request'; error: Error }
  | { kind: 'document'; document: DocumentState };

export type UploadEvent =
  | { type: 'prepare' }
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'uploaded' }
  | { type: 'status'; document: DocumentState }
  | { type: 'fail'; failure: UploadFailure };

export const INITIAL_UPLOAD: UploadState = { phase: 'preparing' };

/** True once nothing more will happen to this upload. */
export function isSettled(state: UploadState): boolean {
  return state.phase === 'done' || state.phase === 'failed';
}

/** A settled state never changes again: late events of a cancelled flow are ignored. */
export function uploadReducer(state: UploadState, event: UploadEvent): UploadState {
  if (isSettled(state)) {
    return state;
  }
  switch (event.type) {
    case 'prepare':
      return { phase: 'preparing' };
    case 'progress':
      return { phase: 'uploading', loaded: event.loaded, total: event.total };
    case 'uploaded':
      return { phase: 'completing' };
    case 'status':
      if (event.document.stage === 'ready') {
        return { phase: 'done', document: event.document };
      }
      if (event.document.stage === 'failed') {
        return { phase: 'failed', failure: { kind: 'document', document: event.document } };
      }
      return { phase: 'processing', document: event.document };
    case 'fail':
      return { phase: 'failed', failure: event.failure };
  }
}

/** The API calls and timers a flow needs; injected so the flow can be tested without a network. */
export interface UploadDeps {
  createUpload: (
    body: { filename: string; contentType: UploadContentType; sizeBytes: number; kind: UploadKind },
    signal: AbortSignal,
  ) => Promise<UploadTicket>;
  put: (
    ticket: UploadTicket,
    body: Blob,
    onProgress: ProgressListener,
    signal: AbortSignal,
  ) => Promise<void>;
  completeUpload: (documentId: string, signal: AbortSignal) => Promise<DocumentState>;
  submitUrl: (url: string, kind: UploadKind, signal: AbortSignal) => Promise<DocumentState>;
  getDocument: (documentId: string, signal: AbortSignal) => Promise<DocumentState>;
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
}

/** Poll delays: quick at first (parsing is seconds), then every ten seconds (extraction is minutes). */
export function pollDelayMs(attempt: number): number {
  return Math.min(2000 * 1.5 ** attempt, 10_000);
}

function isAbort(error: Error, signal: AbortSignal): boolean {
  return signal.aborted || error.name === 'AbortError';
}

async function pollUntilSettled(
  first: DocumentState,
  deps: UploadDeps,
  emit: (event: UploadEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  let document = first;
  emit({ type: 'status', document });
  for (let attempt = 0; document.stage !== 'ready' && document.stage !== 'failed'; attempt += 1) {
    await deps.wait(pollDelayMs(attempt), signal);
    document = await deps.getDocument(document.id, signal);
    emit({ type: 'status', document });
  }
}

async function guarded(
  emit: (event: UploadEvent) => void,
  signal: AbortSignal,
  run: () => Promise<void>,
): Promise<void> {
  try {
    await run();
  } catch (caught) {
    const error = ensureError(caught);
    if (!isAbort(error, signal)) {
      emit({ type: 'fail', failure: { kind: 'request', error } });
    }
  }
}

/**
 * A file upload end to end: ticket → presigned PUT with progress → complete →
 * poll `GET /documents/:id` until the document is ready or failed (R5: the
 * processing is a job; the browser only watches it). Aborting stops the flow
 * silently; every other failure ends in a `fail` event, never in silence.
 */
export async function runFileUpload(
  file: File,
  kind: UploadKind,
  deps: UploadDeps,
  emit: (event: UploadEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const checked = checkFile(file);
  if (!checked.ok) {
    emit({ type: 'fail', failure: { kind: 'file', problem: checked.problem } });
    return;
  }
  await guarded(emit, signal, async () => {
    emit({ type: 'prepare' });
    const ticket = await deps.createUpload(
      {
        filename: checked.filename,
        contentType: checked.contentType,
        sizeBytes: checked.sizeBytes,
        kind,
      },
      signal,
    );
    emit({ type: 'progress', loaded: 0, total: checked.sizeBytes });
    await deps.put(
      ticket,
      file,
      (loaded, total) => {
        emit({ type: 'progress', loaded, total });
      },
      signal,
    );
    emit({ type: 'uploaded' });
    const completed = await deps.completeUpload(ticket.documentId, signal);
    await pollUntilSettled(completed, deps, emit, signal);
  });
}

/** A link the vendor was sent: queued for the worker's SSRF-safe fetcher, then watched the same way. */
export async function runUrlSubmission(
  url: string,
  kind: UploadKind,
  deps: UploadDeps,
  emit: (event: UploadEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  await guarded(emit, signal, async () => {
    emit({ type: 'prepare' });
    const queued = await deps.submitUrl(url, kind, signal);
    await pollUntilSettled(queued, deps, emit, signal);
  });
}

/** Resolves after `ms`, or rejects with an `AbortError` as soon as `signal` aborts. */
export function abortableWait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Cancelled', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    function cancel(): void {
      clearTimeout(timer);
      reject(new DOMException('Cancelled', 'AbortError'));
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}
