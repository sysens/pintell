import { defineJob } from './job-definition.js';
import {
  checkExpertEvidencePayload,
  lookupExpertPayload,
  readExpertSearchPayload,
  transcribeDocumentPayload,
} from './payloads/documents.js';

/**
 * The `extract` queue's jobs for an organization's own tender document, kept
 * apart from the main registry and spread into it.
 *
 * `transcribe-document` comes before a reading when the upload is a scan: it
 * gives the document a text, and queues what `process-upload` would have
 * queued for a readable file. A public scan the extraction sweep queues runs
 * the same job. One document is transcribed once, whatever asks.
 */
export const UPLOAD_READING_JOBS = {
  'read-expert-search': defineJob({
    queue: 'extract',
    payload: readExpertSearchPayload,
    dedupe: (p) => [p.searchId],
  }),
  'transcribe-document': defineJob({
    queue: 'extract',
    payload: transcribeDocumentPayload,
    dedupe: (p) => [p.documentId],
  }),
  // One check of a position at a time; a second click while it runs joins it.
  'check-expert-evidence': defineJob({
    queue: 'extract',
    payload: checkExpertEvidencePayload,
    dedupe: (p) => [p.searchId, p.positionId],
  }),
  // One lookup of an expert at a time, whoever asks: a second click joins it.
  'lookup-expert': defineJob({
    queue: 'extract',
    payload: lookupExpertPayload,
    dedupe: (p) => [p.expertId],
  }),
};
