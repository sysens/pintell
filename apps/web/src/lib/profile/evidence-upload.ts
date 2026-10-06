import type { CreateEvidenceInput } from '@pintell/api-client';
import {
  ensureError,
  type EvidenceDocument,
  type EvidenceType,
  type EvidenceUploadTicket,
} from '@pintell/contracts';

import { type ProgressListener, UploadTransferError } from '@/lib/uploads/put-with-progress';

import { checkEvidenceFile, type EvidenceFileProblem } from './evidence';

/** Where one evidence upload is; every state names what the vendor waits for. */
export type EvidenceUploadState =
  | { phase: 'idle' }
  | { phase: 'preparing' }
  | { phase: 'uploading'; percent: number }
  | { phase: 'completing' }
  | { phase: 'done'; document: EvidenceDocument }
  | { phase: 'failed'; failure: EvidenceUploadFailure };

export type EvidenceUploadFailure =
  | { kind: 'file'; problem: EvidenceFileProblem }
  /** The storage refused the bytes or could not be reached. */
  | { kind: 'transfer' }
  /** An API call failed; the error is translated by its code. */
  | { kind: 'request'; error: Error };

export interface EvidenceUploadInput {
  file: File;
  evidenceType: EvidenceType;
  /** Empty when the vendor gave none. */
  label: string;
  /** `YYYY-MM-DD`, or empty. */
  issuedOn: string;
}

/** The API calls and the storage PUT; injected so the flow can be tested without a network. */
export interface EvidenceUploadDeps {
  create: (body: CreateEvidenceInput, signal: AbortSignal) => Promise<EvidenceUploadTicket>;
  put: (
    ticket: EvidenceUploadTicket,
    body: Blob,
    onProgress: ProgressListener,
    signal: AbortSignal,
  ) => Promise<void>;
  complete: (documentId: string, signal: AbortSignal) => Promise<EvidenceDocument>;
}

function percentOf(loaded: number, total: number): number {
  return total <= 0 ? 0 : Math.min(100, Math.round((loaded / total) * 100));
}

/**
 * One evidence document end to end: check the file → ticket → presigned PUT
 * with progress (the browser sends the bytes straight to storage with
 * exactly the ticket's headers) → complete, after which the document is
 * stored and can back a fact. Resolves with the stored document, or null
 * when it failed (the last state says why) or was cancelled.
 */
export async function runEvidenceUpload(
  input: EvidenceUploadInput,
  deps: EvidenceUploadDeps,
  emit: (state: EvidenceUploadState) => void,
  signal: AbortSignal,
): Promise<EvidenceDocument | null> {
  const checked = checkEvidenceFile(input.file);
  if (!checked.ok) {
    emit({ phase: 'failed', failure: { kind: 'file', problem: checked.problem } });
    return null;
  }
  const label = input.label.trim();
  try {
    emit({ phase: 'preparing' });
    const ticket = await deps.create(
      {
        evidenceType: input.evidenceType,
        filename: checked.filename,
        contentType: checked.contentType,
        sizeBytes: checked.sizeBytes,
        ...(label === '' ? {} : { label }),
        ...(input.issuedOn === '' ? {} : { issuedOn: input.issuedOn }),
      },
      signal,
    );
    emit({ phase: 'uploading', percent: 0 });
    await deps.put(
      ticket,
      input.file,
      (loaded, total) => {
        emit({ phase: 'uploading', percent: percentOf(loaded, total) });
      },
      signal,
    );
    emit({ phase: 'completing' });
    const document = await deps.complete(ticket.documentId, signal);
    emit({ phase: 'done', document });
    return document;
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
