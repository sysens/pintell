import type { CreateExpertSearchInput } from '@pintell/api-client';
import {
  ensureError,
  EXPERT_SEARCH_CONTENT_TYPES,
  EXPERT_SEARCH_MAX_BYTES,
  type ExpertSearch,
  type ExpertSearchTicket,
} from '@pintell/contracts';

import { uploadContentType, uploadFilename } from '@/lib/uploads/files';
import { type ProgressListener, UploadTransferError } from '@/lib/uploads/put-with-progress';

export const MAX_SEARCH_MB = EXPERT_SEARCH_MAX_BYTES / (1024 * 1024);

/** The `accept` attribute of the file picker: what a tender document is published as. */
export const SEARCH_ACCEPT = ['.pdf', '.docx', '.txt', ...EXPERT_SEARCH_CONTENT_TYPES].join(',');

export type SearchFileProblem = 'empty' | 'too_large' | 'unsupported_type';

type SearchContentType = CreateExpertSearchInput['contentType'];

function searchContentType(name: string, browserType: string): SearchContentType | null {
  const declared = uploadContentType(name, browserType);
  return EXPERT_SEARCH_CONTENT_TYPES.find((type) => type === declared) ?? null;
}

/** Checks a picked file before any request is made. */
export function checkSearchFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
): { ok: true; body: CreateExpertSearchInput } | { ok: false; problem: SearchFileProblem } {
  if (file.size === 0) {
    return { ok: false, problem: 'empty' };
  }
  if (file.size > EXPERT_SEARCH_MAX_BYTES) {
    return { ok: false, problem: 'too_large' };
  }
  const contentType = searchContentType(file.name, file.type);
  if (contentType === null) {
    return { ok: false, problem: 'unsupported_type' };
  }
  return {
    ok: true,
    body: { filename: uploadFilename(file.name), contentType, sizeBytes: file.size },
  };
}

/** Where one upload is; every state names what the member waits for. */
export type SearchUploadState =
  | { phase: 'idle' }
  | { phase: 'preparing' }
  | { phase: 'uploading'; percent: number }
  | { phase: 'completing' }
  | { phase: 'done'; searchId: string }
  | { phase: 'failed'; failure: SearchUploadFailure };

export type SearchUploadFailure =
  | { kind: 'file'; problem: SearchFileProblem }
  /** The storage refused the bytes or could not be reached. */
  | { kind: 'transfer' }
  /** An API call failed; the error is translated by its code. */
  | { kind: 'request'; error: Error };

/** The API calls and the storage PUT; injected so the flow can be tested without a network. */
export interface SearchUploadDeps {
  create: (body: CreateExpertSearchInput, signal: AbortSignal) => Promise<ExpertSearchTicket>;
  put: (
    ticket: ExpertSearchTicket,
    body: Blob,
    onProgress: ProgressListener,
    signal: AbortSignal,
  ) => Promise<void>;
  complete: (searchId: string, signal: AbortSignal) => Promise<ExpertSearch>;
}

function percentOf(loaded: number, total: number): number {
  return total <= 0 ? 0 : Math.min(100, Math.round((loaded / total) * 100));
}

/**
 * One tender document end to end: check the file → open the search → presigned
 * PUT with progress (the browser sends the bytes straight to storage) →
 * complete, which queues the reading. Resolves with the search's id, or null
 * when it failed (the last state says why) or was cancelled. The reading
 * itself takes minutes and is watched on the search's own page.
 */
export async function runSearchUpload(
  file: File,
  deps: SearchUploadDeps,
  emit: (state: SearchUploadState) => void,
  signal: AbortSignal,
): Promise<string | null> {
  const checked = checkSearchFile(file);
  if (!checked.ok) {
    emit({ phase: 'failed', failure: { kind: 'file', problem: checked.problem } });
    return null;
  }
  try {
    emit({ phase: 'preparing' });
    const ticket = await deps.create(checked.body, signal);
    emit({ phase: 'uploading', percent: 0 });
    await deps.put(
      ticket,
      file,
      (loaded, total) => {
        emit({ phase: 'uploading', percent: percentOf(loaded, total) });
      },
      signal,
    );
    emit({ phase: 'completing' });
    await deps.complete(ticket.searchId, signal);
    emit({ phase: 'done', searchId: ticket.searchId });
    return ticket.searchId;
  } catch (caught) {
    const error = ensureError(caught);
    if (signal.aborted || error.name === 'AbortError') {
      return null;
    }
    emit({
      phase: 'failed',
      failure:
        error instanceof UploadTransferError ? { kind: 'transfer' } : { kind: 'request', error },
    });
    return null;
  }
}
