import { extractDocument } from '@pintell/documents/extract';
import { mediaType, sniffFormat, suffixForFormat } from '@pintell/documents/fetch';
import { type ObjectStore, sanitizeFilename } from '@pintell/documents/storage';

import { type ExtractedContent, extractedContent } from './document-outcome.js';
import type { StoredBytes } from './document-store.js';

/** A file in hand, before it is stored. */
export interface FileInHand {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  /** Its own name, a path inside an archive included; only the last segment is kept. */
  readonly filename: string | null;
}

/** A file's stored bytes and the text read from them. */
export interface StoredReading {
  readonly bytes: StoredBytes;
  readonly content: ExtractedContent;
}

/**
 * Stores a file content-addressed and reads its text: what a file captured in
 * a bank's session and a document taken out of an archive both go through
 * before their row is written. Nothing is fetched; the bytes are in hand, and
 * handed over: `file.bytes` reads as empty once this returns.
 */
export async function storeAndRead(
  objects: Pick<ObjectStore, 'putContent'>,
  file: FileInHand,
): Promise<StoredReading> {
  const contentType = mediaType(file.contentType);
  const stored = await objects.putContent(file.bytes, {
    suffix: suffixForFormat(sniffFormat(file.bytes, contentType)),
    contentType: contentType === '' ? 'application/octet-stream' : contentType,
  });
  // Stored first, so the parser takes the bytes themselves and the caller is done with them.
  const content = extractedContent(
    await extractDocument(file.bytes, {
      contentType: file.contentType,
      isolate: true,
      transfer: true,
    }),
  );
  return {
    bytes: {
      sha256: stored.sha256,
      storageKey: stored.key,
      sizeBytes: stored.size,
      contentType: file.contentType.slice(0, 200),
      httpStatus: null,
      filename: file.filename === null ? null : sanitizeFilename(file.filename),
    },
    content,
  };
}
