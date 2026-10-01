import {
  API_ROUTES,
  documentStateSchema,
  manualNoticeDuplicatesResponseSchema,
  manualNoticeRecordSchema,
  manualNoticeSavedSchema,
  uploadTicketSchema,
  type createUploadBodySchema,
  type DocumentState,
  type manualNoticeDuplicatesQuerySchema,
  type ManualNoticeDuplicatesResponse,
  type manualNoticeInputSchema,
  type ManualNoticeRecord,
  type ManualNoticeSaved,
  type UploadTicket,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../../transport.js';
import type { BodyOf, QueryOf } from '../../types.js';

export type ManualNoticeDuplicatesParams = QueryOf<typeof manualNoticeDuplicatesQuerySchema>;
export type SaveManualNoticeInput = BodyOf<typeof manualNoticeInputSchema>;
export type ManualNoticeUploadInput = BodyOf<typeof createUploadBodySchema>;

const routes = API_ROUTES.console.notices;

/** Notices operators enter by hand: create, edit, remove, duplicate check, documents. */
export function consoleNoticeEntryApi(t: Transport) {
  return {
    /** Existing notices the one being typed may duplicate, and the id it would take. */
    duplicates: (
      query: ManualNoticeDuplicatesParams,
      options?: CallOptions,
    ): Promise<ManualNoticeDuplicatesResponse> =>
      t.json(
        { method: 'GET', path: routes.duplicates, query, signal: options?.signal },
        manualNoticeDuplicatesResponseSchema,
      ),
    /** A manual notice as its edit form starts from (`conflict` for a bank notice). */
    manual: (id: string, options?: CallOptions): Promise<ManualNoticeRecord> =>
      t.json(
        { method: 'GET', path: routes.manual(id), signal: options?.signal },
        manualNoticeRecordSchema,
      ),
    /** `duplicate_notice` (409) when the id it takes is already held. */
    create: (body: SaveManualNoticeInput, options?: CallOptions): Promise<ManualNoticeSaved> =>
      t.json(
        { method: 'POST', path: routes.list, body, signal: options?.signal },
        manualNoticeSavedSchema,
      ),
    /** Full replace of a manual notice; bank notices are read-only (`conflict`). */
    update: (
      id: string,
      body: SaveManualNoticeInput,
      options?: CallOptions,
    ): Promise<ManualNoticeSaved> =>
      t.json(
        { method: 'PUT', path: routes.detail(id), body, signal: options?.signal },
        manualNoticeSavedSchema,
      ),
    remove: (id: string, options?: CallOptions): Promise<void> =>
      t.empty({ method: 'DELETE', path: routes.detail(id), signal: options?.signal }),
    /** A presigned PUT for a public file of a manual notice; then call `completeUpload`. */
    upload: (
      id: string,
      body: ManualNoticeUploadInput,
      options?: CallOptions,
    ): Promise<UploadTicket> =>
      t.json(
        { method: 'POST', path: routes.uploads(id), body, signal: options?.signal },
        uploadTicketSchema,
      ),
    completeUpload: (
      id: string,
      documentId: string,
      options?: CallOptions,
    ): Promise<DocumentState> =>
      t.json(
        { method: 'POST', path: routes.completeUpload(id, documentId), signal: options?.signal },
        documentStateSchema,
      ),
    /** Unlinks a document from a manual notice; an upload made for it is deleted. */
    removeDocument: (id: string, documentId: string, options?: CallOptions): Promise<void> =>
      t.empty({
        method: 'DELETE',
        path: routes.document(id, documentId),
        signal: options?.signal,
      }),
  };
}

export type ConsoleNoticeEntryApi = ReturnType<typeof consoleNoticeEntryApi>;
