import type { Readable } from 'node:stream';

import type { UploadRefusal } from './uploads.js';

export interface StoredObject {
  readonly key: string;
  readonly sha256: string;
  readonly size: number;
  /** `false` when identical bytes were already stored under this key. */
  readonly created: boolean;
}

export interface ObjectHead {
  readonly size: number;
  readonly contentType: string | null;
  readonly etag: string | null;
  readonly lastModified: Date | null;
}

export interface ObjectStream {
  readonly body: Readable;
  readonly size: number | null;
  readonly contentType: string | null;
}

export interface PresignedUpload {
  readonly method: 'PUT';
  readonly url: string;
  readonly key: string;
  /** Send exactly these; both are part of the signature. */
  readonly headers: { readonly 'content-type': string; readonly 'content-length': string };
  readonly expiresAt: Date;
}

export interface UploadRequest {
  readonly organizationId: string;
  readonly documentId: string;
  readonly contentType: string;
  readonly contentLength: number;
  readonly expiresInSeconds?: number;
}

export interface ObjectUploadRequest {
  readonly key: string;
  readonly contentType: string;
  readonly contentLength: number;
  readonly expiresInSeconds?: number;
}

export interface DownloadOptions {
  readonly filename: string;
  readonly contentType?: string;
  readonly expiresInSeconds?: number;
}

export type PresignUploadResult =
  | { readonly ok: true; readonly upload: PresignedUpload }
  | { readonly ok: false; readonly code: UploadRefusal; readonly detail: string };

export type UploadVerification =
  | { readonly ok: true; readonly head: ObjectHead }
  | { readonly ok: false; readonly reason: 'missing' | 'size_mismatch' | 'type_mismatch' };

export interface CopyObjectOptions {
  /**
   * What happens when the target key already exists: `true` replaces it (plain
   * S3 semantics), `false` sends `If-None-Match: *` so the store refuses. There
   * is no default; every caller states which one it means.
   */
  readonly overwrite: boolean;
  /**
   * Copy only while the source still has this ETag (`x-amz-copy-source-if-match`),
   * i.e. exactly the version the caller inspected, never one written since.
   */
  readonly sourceEtag?: string;
}

export type CopyObjectResult =
  | { readonly ok: true; readonly etag: string | null }
  | {
      readonly ok: false;
      readonly reason: 'source_missing' | 'source_changed' | 'target_exists';
    };
