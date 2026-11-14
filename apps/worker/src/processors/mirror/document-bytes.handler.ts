import type { DocumentFormat } from '@pintell/contracts';
import { type Database, storedDocumentBytes } from '@pintell/db';
import { documents } from '@pintell/db/schema';
import { DEFAULT_MAX_BYTES, mediaType, suffixForFormat } from '@pintell/documents/fetch';
import { ObjectStore } from '@pintell/documents/storage';
import type { JobPayload } from '@pintell/jobs';
import type { IfiClient } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import type { WorkerSettings } from '../../config/env.js';
import { DATABASE, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { IFI_CLIENT } from './ifi-client.js';

/** A mirrored document as the copy needs it. */
export interface BytesTarget {
  readonly id: string;
  readonly ifiId: string | null;
  readonly sha256: string | null;
  readonly storageKey: string | null;
  readonly format: DocumentFormat | null;
  readonly contentType: string | null;
  readonly sizeBytes: number | null;
}

export abstract class DocumentBytesStore {
  abstract target(documentId: string): Promise<BytesTarget | null>;
  /** Records the key only while the row still names these bytes and has none. */
  abstract recordKey(documentId: string, sha256: string, storageKey: string): Promise<boolean>;
  abstract storedBytes(): Promise<number>;
}

@Injectable()
export class DrizzleDocumentBytesStore extends DocumentBytesStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async target(documentId: string): Promise<BytesTarget | null> {
    const [row] = await this.db
      .select({
        id: documents.id,
        ifiId: documents.ifiId,
        sha256: documents.sha256,
        storageKey: documents.storageKey,
        format: documents.format,
        contentType: documents.contentType,
        sizeBytes: documents.sizeBytes,
      })
      .from(documents)
      .where(and(eq(documents.id, documentId), isNull(documents.ownerOrganizationId)));
    return row ?? null;
  }

  async recordKey(documentId: string, sha256: string, storageKey: string): Promise<boolean> {
    const updated = await this.db
      .update(documents)
      .set({ storageKey })
      .where(
        and(
          eq(documents.id, documentId),
          eq(documents.sha256, sha256),
          isNull(documents.storageKey),
        ),
      )
      .returning({ id: documents.id });
    return updated.length > 0;
  }

  storedBytes(): Promise<number> {
    return storedDocumentBytes(this.db);
  }
}

/** A copy refused because the file is larger than the harvest's limit. */
export class DocumentTooLargeError extends RangeError {}

/** Reads a decrypted stream to its end, refusing more than `limit` bytes. */
export async function readBounded(
  stream: ReadableStream<Uint8Array>,
  limit: number,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) {
      break;
    }
    size += next.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new DocumentTooLargeError(`the document is larger than ${String(limit)} bytes`);
    }
    parts.push(next.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

/**
 * `mirror-document-bytes` (docs/MIRROR.md, "Document bytes"): copies one
 * mirrored public document's bytes from the aggregator into Pintell's bucket,
 * content-addressed exactly where the harvest stores them, so the source
 * viewer and the PDF viewer read them as before. The SDK decrypts the age
 * stream and checks the service's signed digest when the last byte arrives;
 * the bytes are stored only after that, and recorded only if they are still
 * the version the row names. Eager copies respect the harvest's storage cap
 * (DOCUMENT_STORAGE_MAX_GB); a copy a reader asked for does not wait on it.
 */
@Injectable()
export class MirrorDocumentBytesHandler {
  constructor(
    @Inject(IFI_CLIENT) private readonly client: IfiClient | null,
    private readonly store: DocumentBytesStore,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'putContent'>,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(
    payload: JobPayload<'mirror-document-bytes'>,
    context: JobContext,
  ): Promise<JobResult> {
    // Shadow mode leaves documents to Pintell's own harvest.
    if (this.settings.mirror.mode !== 'write' || this.client === null) {
      return { skipped: 'mirror_not_writing' };
    }
    const target = await this.store.target(payload.documentId);
    if (target === null) {
      return { skipped: 'missing' };
    }
    if (target.ifiId === null) {
      return { skipped: 'not_mirrored' };
    }
    if (target.storageKey !== null) {
      return { skipped: 'stored' };
    }
    if (target.sha256 === null) {
      return { skipped: 'no_bytes_upstream' };
    }
    const limit = this.settings.tunables.harvest.maxBytes ?? DEFAULT_MAX_BYTES;
    if (target.sizeBytes !== null && target.sizeBytes > limit) {
      return { skipped: 'too_large', sizeBytes: target.sizeBytes };
    }
    if (payload.reason === 'eager') {
      const cap = this.settings.tunables.harvest.storageMaxBytes;
      if ((await this.store.storedBytes()) >= cap) {
        return { skipped: 'storage_full' };
      }
    }
    const stream = await this.client.documents.content(target.ifiId, { signal: context.signal });
    let bytes: Uint8Array;
    try {
      bytes = await readBounded(stream, limit);
    } catch (caught) {
      if (caught instanceof DocumentTooLargeError) {
        // Its size was unknown up front: a retry would only download it to the limit again.
        return { skipped: 'too_large', limit };
      }
      throw caught;
    }
    const contentType = mediaType(target.contentType);
    const stored = await this.objects.putContent(bytes, {
      suffix: suffixForFormat(target.format),
      contentType: contentType === '' ? 'application/octet-stream' : contentType,
    });
    if (stored.sha256 !== target.sha256) {
      // The document changed after this job was queued; its next change resets the row.
      context.log.warn(
        { documentId: target.id },
        'mirrored bytes are another version than the row',
      );
      return { skipped: 'version_moved', key: stored.key };
    }
    const recorded = await this.store.recordKey(target.id, stored.sha256, stored.key);
    return {
      stored: stored.key,
      bytes: stored.size,
      created: stored.created,
      recorded,
      reason: payload.reason,
    };
  }
}
