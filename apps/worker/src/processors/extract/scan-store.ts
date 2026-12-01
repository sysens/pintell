import type {
  DocumentFormat,
  DocumentOrigin,
  DocumentStatus,
  TextTranscription,
} from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { documents, documentTexts } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE } from '../../infra/tokens.js';

/** A stored document as its transcription reads it. */
export interface StoredScan {
  readonly id: string;
  readonly origin: DocumentOrigin;
  readonly ownerOrganizationId: string | null;
  readonly uploadedByUserId: string | null;
  readonly status: DocumentStatus;
  readonly format: DocumentFormat | null;
  readonly pageCount: number | null;
  readonly storageKey: string | null;
  readonly filename: string | null;
  readonly lastError: string | null;
}

/** What a transcription leaves as the document's text. */
export interface ScanText {
  readonly text: string;
  readonly truncated: boolean;
  /** Why the text is incomplete (`transcription_gaps: …`); null when it is whole. */
  readonly note: string | null;
  /** What made the text and what it left out, kept beside it. */
  readonly transcription: TextTranscription;
}

/** A transcribed scan as its second reading needs it: the file, the text, the record. */
export interface TranscribedScan {
  readonly storageKey: string | null;
  readonly text: string;
  readonly transcription: TextTranscription;
}

/**
 * The document rows a transcription reads and writes. Both writes hold only
 * for a row still `no_text`, so a scan is given its text once: a second run
 * of the job finds it `fetched` and neither pays nor overwrites.
 */
export abstract class ScanStore {
  abstract find(documentId: string): Promise<StoredScan | null>;
  /**
   * Stores the transcription as the document's text, marked `transcribed`
   * with its record, and makes the document `fetched`. `has_text_layer` stays
   * false: that the file is a scan remains true.
   */
  abstract saveText(documentId: string, text: ScanText, now: Date): Promise<void>;
  /**
   * Leaves the scan `no_text` with the reason, in place of the queued note.
   * `retryAt`: when the extraction sweep may queue a public scan again (null:
   * not on its own; an organization's upload is never queued by the sweep).
   */
  abstract fail(
    documentId: string,
    reason: string,
    now: Date,
    retryAt?: Date | null,
  ): Promise<void>;
  /** The document's text when it is a transcription, with its record; null for any other text. */
  abstract transcribed(documentId: string): Promise<TranscribedScan | null>;
}

/** documents.id is a UUID; anything else cannot name a row and must not reach the query. */
const documentIdSchema = z.uuid();

@Injectable()
export class DrizzleScanStore extends ScanStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async find(documentId: string): Promise<StoredScan | null> {
    if (!documentIdSchema.safeParse(documentId).success) {
      return null;
    }
    const [row] = await this.db
      .select({
        id: documents.id,
        origin: documents.origin,
        ownerOrganizationId: documents.ownerOrganizationId,
        uploadedByUserId: documents.uploadedByUserId,
        status: documents.status,
        format: documents.format,
        pageCount: documents.pageCount,
        storageKey: documents.storageKey,
        filename: documents.filename,
        lastError: documents.lastError,
      })
      .from(documents)
      .where(eq(documents.id, documentId));
    return row ?? null;
  }

  async saveText(documentId: string, text: ScanText, now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      const updated = await tx
        .update(documents)
        .set({
          status: 'fetched',
          textChars: text.text.length,
          lastError: text.note,
          lastAttemptAt: now,
          nextAttemptAt: null,
          // When the text arrived: a private extraction is "already done" only after it.
          fetchedAt: now,
        })
        .where(and(eq(documents.id, documentId), eq(documents.status, 'no_text')))
        .returning({ id: documents.id });
      if (updated.length === 0) {
        return;
      }
      const row = {
        text: text.text,
        truncated: text.truncated,
        source: 'transcribed' as const,
        transcription: text.transcription,
        extractedAt: now,
      };
      await tx
        .insert(documentTexts)
        .values({ documentId, ...row })
        .onConflictDoUpdate({ target: documentTexts.documentId, set: row });
    });
  }

  async fail(
    documentId: string,
    reason: string,
    now: Date,
    retryAt: Date | null = null,
  ): Promise<void> {
    await this.db
      .update(documents)
      .set({ lastError: reason.slice(0, 1000), lastAttemptAt: now, nextAttemptAt: retryAt })
      .where(and(eq(documents.id, documentId), eq(documents.status, 'no_text')));
  }

  async transcribed(documentId: string): Promise<TranscribedScan | null> {
    if (!documentIdSchema.safeParse(documentId).success) {
      return null;
    }
    const [row] = await this.db
      .select({
        storageKey: documents.storageKey,
        text: documentTexts.text,
        transcription: documentTexts.transcription,
      })
      .from(documentTexts)
      .innerJoin(documents, eq(documents.id, documentTexts.documentId))
      .where(
        and(eq(documentTexts.documentId, documentId), eq(documentTexts.source, 'transcribed')),
      );
    if (row === undefined) {
      return null;
    }
    const { storageKey, text, transcription } = row;
    return transcription === null ? null : { storageKey, text, transcription };
  }
}
