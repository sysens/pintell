import { UNOPENED_ARCHIVE_PREFIX } from '@pintell/contracts';
import { expandArchive } from '@pintell/documents/archive';
import { ObjectStore } from '@pintell/documents/storage';
import { Inject, Injectable } from '@nestjs/common';

import { memberContentType, memberSourceKey } from '../ingest/captured-archive.js';
import { ArchiveMemberStore } from './archive-members.js';
import type { ExtractedContent } from './document-outcome.js';
import { DocumentStore } from './document-store.js';
import { storeAndRead } from './stored-reading.js';

/** A document read out of a harvested archive. */
export interface ArchiveMemberRead {
  readonly documentId: string;
  /** Text worth reading came out, so indexing and extraction follow. */
  readonly readable: boolean;
}

/** What opening a harvested archive left: the archive row's own content and its documents. */
export interface ArchiveReading {
  readonly content: ExtractedContent;
  readonly members: readonly ArchiveMemberRead[];
  /** Entries left inside: not documents, nested archives, encrypted or past the ceilings. */
  readonly skipped: number;
}

/** The archive as its own row records it. */
export interface HarvestedArchive {
  readonly id: string;
  readonly bytes: Uint8Array;
  readonly sha256: string;
  /** The name the host served it under, the title of every document inside. */
  readonly filename: string | null;
}

/** The key every document of a harvested archive is filed under, before `!/<path>`. */
export function harvestedArchiveKey(archiveId: string): string {
  return `harvest:${archiveId}`;
}

function archiveContent(status: 'fetched' | 'no_text', problem: string | null): ExtractedContent {
  return {
    status,
    format: null,
    pageCount: null,
    hasTextLayer: null,
    text: '',
    truncated: false,
    spans: [],
    problem: problem === null ? null : `${UNOPENED_ARCHIVE_PREFIX}${problem}`.slice(0, 1000),
  };
}

function unopened(problem: string): ArchiveReading {
  return { content: archiveContent('no_text', problem), members: [], skipped: 0 };
}

/**
 * Opens an archive the harvest fetched (a borrower's "registration form" zip,
 * a works tender's drawings) and reads the documents inside it as the EBRD
 * capture does: each one stored, read and recorded as a document of its own,
 * filed under the archive and linked to every notice linking it. The archive
 * row keeps the archive's bytes and becomes `fetched` once a document came
 * out; one that cannot be opened is `no_text` with an `archive: ` reason, so it
 * is never shown as a scan. The caller opens public archives only: the
 * documents inside become public rows.
 */
@Injectable()
export class ArchiveReader {
  constructor(
    @Inject(ArchiveMemberStore) private readonly members: Pick<ArchiveMemberStore, 'save'>,
    @Inject(DocumentStore) private readonly documents: Pick<DocumentStore, 'saveContent'>,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'putContent'>,
  ) {}

  async read(archive: HarvestedArchive, now: Date): Promise<ArchiveReading> {
    // Hashed and stored already: the archive's bytes move to 7-Zip's thread, not a copy.
    const outcome = await expandArchive(archive.bytes, { isolate: true, transfer: true });
    if (outcome.kind === 'failed') {
      return unopened(`${outcome.reason}: ${outcome.detail}`);
    }
    if (outcome.members.length === 0) {
      return unopened(`no document inside (${outcome.skipped.length} other entries)`);
    }
    const read: ArchiveMemberRead[] = [];
    for (const member of outcome.members) {
      const { bytes, content } = await storeAndRead(this.objects, {
        bytes: member.bytes,
        contentType: memberContentType(member.path),
        filename: member.path,
      });
      const documentId = await this.members.save(archive.id, {
        sourceKey: memberSourceKey(harvestedArchiveKey(archive.id), member.path),
        version: archive.sha256,
        title: archive.filename ?? member.path,
        filename: bytes.filename,
      });
      await this.documents.saveContent(documentId, bytes, content, 1, now);
      read.push({ documentId, readable: content.status === 'fetched' });
    }
    return {
      content: archiveContent('fetched', null),
      members: read,
      skipped: outcome.skipped.length,
    };
  }
}
