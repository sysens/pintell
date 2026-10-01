import {
  expertPhotoContentTypeSchema,
  MAX_EXPERT_PHOTO_BYTES,
  type ExpertPhotoContentType,
} from '@pintell/contracts';

export const MAX_PHOTO_MEGABYTES = MAX_EXPERT_PHOTO_BYTES / (1024 * 1024);

export type PhotoFileCheck =
  | { ok: true; contentType: ExpertPhotoContentType }
  | { ok: false; reason: 'wrongType' | 'tooLarge' | 'empty' };

/** The upload endpoint's own limits, checked before asking it for a ticket. */
export function checkPhotoFile(file: Pick<File, 'type' | 'size'>): PhotoFileCheck {
  const type = expertPhotoContentTypeSchema.safeParse(file.type);
  if (!type.success) {
    return { ok: false, reason: 'wrongType' };
  }
  if (file.size === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (file.size > MAX_EXPERT_PHOTO_BYTES) {
    return { ok: false, reason: 'tooLarge' };
  }
  return { ok: true, contentType: type.data };
}

/** Why the PUT to storage did not finish. */
export class PhotoUploadError extends Error {
  constructor(
    readonly reason: 'rejected' | 'network' | 'cancelled',
    readonly status: number | null = null,
  ) {
    super(`Photo upload ${reason}${status === null ? '' : ` (HTTP ${String(status)})`}`);
    this.name = 'PhotoUploadError';
  }
}

/** Headers the browser sets itself and refuses to let a script set. */
const BROWSER_HEADERS: ReadonlySet<string> = new Set(['content-length', 'host', 'connection']);

/**
 * PUTs the file to a presigned URL with the signed headers. XMLHttpRequest rather than
 * fetch, because only it reports upload progress. `Content-Length` comes from the file.
 * The notice form's document uploads reuse it without progress or cancelling.
 */
export function putPhoto({
  url,
  headers,
  file,
  signal,
  onProgress,
}: {
  url: string;
  headers: Readonly<Record<string, string>>;
  file: Blob;
  signal?: AbortSignal;
  onProgress?: (ratio: number) => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(new PhotoUploadError('cancelled'));
      return;
    }
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) {
      if (!BROWSER_HEADERS.has(name.toLowerCase())) {
        request.setRequestHeader(name, value);
      }
    }
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(event.loaded / event.total);
      }
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
      } else {
        reject(new PhotoUploadError('rejected', request.status));
      }
    };
    request.onerror = () => {
      reject(new PhotoUploadError('network'));
    };
    request.onabort = () => {
      reject(new PhotoUploadError('cancelled'));
    };
    signal?.addEventListener(
      'abort',
      () => {
        request.abort();
      },
      { once: true },
    );
    request.send(file);
  });
}
