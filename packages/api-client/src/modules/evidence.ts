import {
  API_ROUTES,
  evidenceDocumentSchema,
  evidenceFileSchema,
  evidenceListSchema,
  evidenceUploadTicketSchema,
  type createEvidenceBodySchema,
  type EvidenceDocument,
  type EvidenceFile,
  type EvidenceList,
  type EvidenceUploadTicket,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf } from '../types.js';

export type CreateEvidenceInput = BodyOf<typeof createEvidenceBodySchema>;

/**
 * The organization's evidence documents (M3 §2): the contract, certificate or
 * statement a profile fact points at. An upload is three steps, as for tender
 * documents: `create` returns a presigned PUT, the browser sends the bytes
 * straight to storage with exactly the ticket's headers, then `complete`
 * verifies them and the document becomes `stored` — only then can it back a
 * fact. Creating, completing and deleting are an administrator's.
 */
export function evidenceApi(t: Transport) {
  return {
    /** Newest first; documents still `awaiting_upload` are listed but back nothing. */
    list: (options?: CallOptions): Promise<EvidenceList> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.evidence, signal: options?.signal },
        evidenceListSchema,
      ),
    create: (body: CreateEvidenceInput, options?: CallOptions): Promise<EvidenceUploadTicket> =>
      t.json(
        { method: 'POST', path: API_ROUTES.organization.evidence, body, signal: options?.signal },
        evidenceUploadTicketSchema,
      ),
    complete: (documentId: string, options?: CallOptions): Promise<EvidenceDocument> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.organization.evidenceComplete(documentId),
          signal: options?.signal,
        },
        evidenceDocumentSchema,
      ),
    /** A short-lived presigned GET for the document's bytes. */
    file: (documentId: string, options?: CallOptions): Promise<EvidenceFile> =>
      t.json(
        {
          method: 'GET',
          path: API_ROUTES.organization.evidenceFile(documentId),
          signal: options?.signal,
        },
        evidenceFileSchema,
      ),
    /** Deletes the document and unlinks it from every fact that cited it. */
    remove: (documentId: string, options?: CallOptions): Promise<void> =>
      t.empty({
        method: 'DELETE',
        path: API_ROUTES.organization.evidenceDetail(documentId),
        signal: options?.signal,
      }),
  };
}

export type EvidenceApi = ReturnType<typeof evidenceApi>;
