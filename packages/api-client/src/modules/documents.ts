import {
  API_ROUTES,
  documentFileSchema,
  documentStateSchema,
  uploadTicketSchema,
  type createUploadBodySchema,
  type DocumentFile,
  type DocumentState,
  type submitDocumentUrlBodySchema,
  type torLetterBodySchema,
  type TorLetterStreamEvent,
  type UploadTicket,
} from '@pintell/contracts';

import { streamTorLetter } from '../streams.js';
import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf } from '../types.js';

export type CreateUploadInput = BodyOf<typeof createUploadBodySchema>;
export type SubmitDocumentUrlInput = BodyOf<typeof submitDocumentUrlBodySchema>;
export type TorLetterInput = BodyOf<typeof torLetterBodySchema>;

/**
 * Private vendor documents. An upload is three steps: `createUpload` returns a
 * presigned PUT, the browser sends the bytes straight to storage, then
 * `completeUpload` queues processing; poll `get` until `stage` settles.
 */
export function documentsApi(t: Transport) {
  return {
    createUpload: (
      tenderId: string,
      body: CreateUploadInput,
      options?: CallOptions,
    ): Promise<UploadTicket> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.tenders.uploads(tenderId),
          body,
          signal: options?.signal,
        },
        uploadTicketSchema,
      ),
    completeUpload: (
      tenderId: string,
      documentId: string,
      options?: CallOptions,
    ): Promise<DocumentState> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.tenders.completeUpload(tenderId, documentId),
          signal: options?.signal,
        },
        documentStateSchema,
      ),
    submitUrl: (
      tenderId: string,
      body: SubmitDocumentUrlInput,
      options?: CallOptions,
    ): Promise<DocumentState> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.tenders.uploadUrl(tenderId),
          body,
          signal: options?.signal,
        },
        documentStateSchema,
      ),
    get: (documentId: string, options?: CallOptions): Promise<DocumentState> =>
      t.json(
        { method: 'GET', path: API_ROUTES.documents.detail(documentId), signal: options?.signal },
        documentStateSchema,
      ),
    /** A short-lived presigned GET for the document's bytes. */
    fileUrl: (documentId: string, options?: CallOptions): Promise<DocumentFile> =>
      t.json(
        { method: 'GET', path: API_ROUTES.documents.file(documentId), signal: options?.signal },
        documentFileSchema,
      ),
    torLetter: (
      tenderId: string,
      body: TorLetterInput,
      options?: CallOptions,
    ): AsyncGenerator<TorLetterStreamEvent, void, undefined> =>
      streamTorLetter(t, tenderId, body, options),
  };
}

export type DocumentsApi = ReturnType<typeof documentsApi>;
