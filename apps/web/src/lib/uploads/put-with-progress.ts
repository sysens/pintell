import type { UploadTicket } from '@pintell/contracts';

/** The storage answered the PUT with a failure status (0: no answer at all). */
export class UploadTransferError extends Error {
  override readonly name = 'UploadTransferError';
  readonly status: number;

  constructor(status: number) {
    super(`The file could not be sent to storage (HTTP ${String(status)})`);
    this.status = status;
  }
}

/** Header names a page may not set; the browser derives them from the body. */
const FORBIDDEN_HEADERS = new Set(['content-length', 'host', 'connection']);

export type ProgressListener = (loaded: number, total: number) => void;

/**
 * Sends the bytes straight to object storage with the ticket's method and
 * exactly the ticket's headers (the presigned signature covers them).
 * XMLHttpRequest rather than fetch because only it reports upload progress.
 * Rejects with `UploadTransferError`, or with an `AbortError` when `signal` aborts.
 */
export function putWithProgress(
  ticket: UploadTicket,
  body: Blob,
  onProgress: ProgressListener,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(new DOMException('The upload was cancelled', 'AbortError'));
      return;
    }
    const request = new XMLHttpRequest();
    request.open(ticket.method, ticket.uploadUrl);
    for (const [name, value] of Object.entries(ticket.headers)) {
      if (!FORBIDDEN_HEADERS.has(name.toLowerCase())) {
        request.setRequestHeader(name, value);
      }
    }
    const abort = (): void => {
      request.abort();
    };
    const finish = (): void => {
      signal?.removeEventListener('abort', abort);
    };
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded, event.total);
      }
    });
    request.addEventListener('load', () => {
      finish();
      if (request.status >= 200 && request.status < 300) {
        onProgress(body.size, body.size);
        resolve();
      } else {
        reject(new UploadTransferError(request.status));
      }
    });
    request.addEventListener('error', () => {
      finish();
      reject(new UploadTransferError(0));
    });
    request.addEventListener('abort', () => {
      finish();
      reject(new DOMException('The upload was cancelled', 'AbortError'));
    });
    signal?.addEventListener('abort', abort, { once: true });
    request.send(body);
  });
}
