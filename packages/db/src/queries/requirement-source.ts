import type { DocumentKind } from '@pintell/contracts';
import { sql } from 'drizzle-orm';

import { qualified } from '../helpers/qualified.js';
import { requirements } from '../schema/compliance-requirements.js';
import { documents, noticeDocuments } from '../schema/documents.js';

/** The link's own kind when the notice named one, else the document's (as extraction reads it). */
export const linkedDocumentKind = sql<DocumentKind>`case when ${noticeDocuments.kind} = 'other' then ${documents.kind} else ${noticeDocuments.kind} end`;

/**
 * The kind of the document a requirement was read from, as its notice links
 * it (the document's own kind for an unlinked one); null for the notice body.
 * One expression for the API and the worker, so the operator's
 * `RFP_IN_TOR_COMPLIANCE` switch filters the same rows in a live assessment
 * and in a cached score.
 */
export const requirementSourceKind = sql<DocumentKind | null>`(select ${linkedDocumentKind} from ${documents} left join ${noticeDocuments} on ${noticeDocuments.documentId} = ${documents.id} and ${noticeDocuments.noticeId} = ${qualified(requirements.noticeId)} where ${documents.id} = ${qualified(requirements.sourceDocumentId)})`;
