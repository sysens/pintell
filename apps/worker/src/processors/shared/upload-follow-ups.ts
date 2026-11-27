import type { JobProducer } from '../../infra/job-producer.js';

/** An organization's upload and what it was uploaded for: a notice or an expert search. */
export interface PrivateUpload {
  readonly documentId: string;
  readonly organizationId: string;
  readonly noticeId?: string | undefined;
  readonly expertSearchId?: string | undefined;
}

/**
 * What a readable organization upload is handed on to, for its owner only.
 * A tender document of an expert search is read for its positions and indexed
 * nowhere: it belongs to no notice a search could lead to. A notice's upload
 * goes to private extraction and to the index.
 *
 * Shared by the two steps that can make an upload readable: the parser
 * (`process-upload`) and, for a scan, the transcription (`transcribe-document`).
 */
export async function queuePrivateFollowUps(
  jobs: JobProducer,
  upload: PrivateUpload,
  requestId: string,
): Promise<string[]> {
  const options = { requestId };
  const { documentId, organizationId } = upload;
  if (upload.expertSearchId !== undefined) {
    await jobs.enqueue(
      'extract',
      'read-expert-search',
      { searchId: upload.expertSearchId, documentId, organizationId },
      options,
    );
    return ['read-expert-search'];
  }
  if (upload.noticeId === undefined) {
    return [];
  }
  const extraction = { documentId, organizationId, noticeId: upload.noticeId };
  await jobs.enqueue('extract', 'extract-upload', extraction, options);
  await jobs.enqueue('index', 'index-document', { documentId }, options);
  return ['extract-upload', 'index-document'];
}
