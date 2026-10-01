import type { DocumentKind } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { documents, noticeDocuments } from '@pintell/db/schema';
import { extractDocument } from '@pintell/documents/extract';
import { mediaType, sniffFormat, suffixForFormat } from '@pintell/documents/fetch';
import { ObjectStore, sanitizeFilename } from '@pintell/documents/storage';
import type { CapturedFile, CapturedFileStore } from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, like, sql } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import { extractedContent } from '../harvest/document-outcome.js';
import { DocumentStore } from '../harvest/document-store.js';
import {
  ARCHIVE_MEMBER_SEPARATOR,
  archiveSourceKey,
  expandCapturedArchive,
} from './captured-archive.js';

/** A captured file's row identity: what the source calls it and what it is to the tender. */
export interface CapturedIdentity {
  readonly sourceKey: string;
  readonly version: string | null;
  readonly kind: DocumentKind;
  readonly title: string;
  readonly filename: string | null;
}

/** Captured-document rows, kept apart so the capture logic is tested without a database. */
export abstract class CapturedDocumentStore {
  /** Source key → stored version, for the captured files already linked to the notice. */
  abstract versions(noticeId: string): Promise<ReadonlyMap<string, string | null>>;
  /** The row for this source key, created or refreshed; returns its id. */
  abstract saveIdentity(identity: CapturedIdentity): Promise<string>;
  /** Links the captured documents named by source key to the notice; returns how many exist. */
  abstract link(
    noticeId: string,
    files: readonly {
      readonly sourceKey: string;
      readonly kind: DocumentKind;
      readonly title: string;
    }[],
  ): Promise<number>;
}

@Injectable()
export class DrizzleCapturedDocumentStore extends CapturedDocumentStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async versions(noticeId: string): Promise<ReadonlyMap<string, string | null>> {
    const rows = await this.db
      .select({ sourceKey: documents.sourceKey, version: documents.sourceVersion })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(and(eq(noticeDocuments.noticeId, noticeId), eq(documents.origin, 'captured')));
    const versions = new Map<string, string | null>();
    for (const { sourceKey, version } of rows) {
      if (sourceKey === null) continue;
      versions.set(sourceKey, version);
      // An archive is held through its members, which carry its version.
      const archive = archiveSourceKey(sourceKey);
      if (!versions.has(archive)) versions.set(archive, version);
    }
    return versions;
  }

  async saveIdentity(identity: CapturedIdentity): Promise<string> {
    const set = {
      sourceVersion: identity.version,
      kind: identity.kind,
      title: identity.title,
      ...(identity.filename === null ? {} : { filename: identity.filename }),
    };
    const [row] = await this.db
      .insert(documents)
      .values({ ...set, origin: 'captured', sourceKey: identity.sourceKey })
      .onConflictDoUpdate({ target: documents.sourceKey, set })
      .returning({ id: documents.id });
    if (row === undefined) {
      throw new Error(`captured document ${identity.sourceKey} was not written`);
    }
    return row.id;
  }

  async link(
    noticeId: string,
    files: readonly {
      readonly sourceKey: string;
      readonly kind: DocumentKind;
      readonly title: string;
    }[],
  ): Promise<number> {
    if (files.length === 0) {
      return 0;
    }
    const keys = files.map((file) => file.sourceKey);
    const rows = await this.db
      .select({ id: documents.id, sourceKey: documents.sourceKey })
      .from(documents)
      .where(inArray(documents.sourceKey, keys));
    const found = new Set(rows.map((row) => row.sourceKey));
    // A key held by no row of its own may be an archive stored as its members.
    const missing = keys.filter((key) => !found.has(key));
    const members =
      missing.length === 0
        ? []
        : await this.db
            .select({ id: documents.id, sourceKey: documents.sourceKey })
            .from(documents)
            .where(
              and(
                like(documents.sourceKey, `%${ARCHIVE_MEMBER_SEPARATOR}%`),
                inArray(
                  sql`split_part(${documents.sourceKey}, ${ARCHIVE_MEMBER_SEPARATOR}, 1)`,
                  missing,
                ),
              ),
            );
    const ids = new Map<string, string[]>();
    for (const row of [...rows, ...members]) {
      if (row.sourceKey === null) continue;
      const key = archiveSourceKey(row.sourceKey);
      ids.set(key, [...(ids.get(key) ?? []), row.id]);
    }
    const pairs = files.flatMap((file) =>
      (ids.get(file.sourceKey) ?? []).map((documentId) => ({
        noticeId,
        documentId,
        kind: file.kind,
        linkText: file.title.slice(0, 500),
      })),
    );
    if (pairs.length > 0) {
      await this.db
        .insert(noticeDocuments)
        .values(pairs)
        .onConflictDoUpdate({
          target: [noticeDocuments.noticeId, noticeDocuments.documentId],
          set: { kind: sql`excluded.kind` },
        });
    }
    return pairs.length;
  }
}

/** A captured file stored this run, for the index and extraction follow-ups. */
export interface SavedCapture {
  readonly documentId: string;
  readonly noticeId: string;
}

/**
 * Where a source adapter's in-session downloads go (`CapturedFileStore`): each
 * file is stored content-addressed, its text extracted and its row written as
 * soon as it arrives, so the walk never holds more than one file's bytes. One
 * instance per run remembers what it saved.
 */
export class CapturedFileRun implements CapturedFileStore {
  readonly saved: SavedCapture[] = [];

  constructor(
    private readonly store: CapturedDocumentStore,
    private readonly documents: Pick<DocumentStore, 'saveContent'>,
    private readonly objects: Pick<ObjectStore, 'putContent'>,
    private readonly clock: Clock,
  ) {}

  readonly versions = (noticeId: string): Promise<ReadonlyMap<string, string | null>> =>
    this.store.versions(noticeId);

  /** Documents left inside the archives saved this run, and why. */
  readonly skipped: { readonly archive: string; readonly path: string; readonly reason: string }[] =
    [];

  /** A file, or an archive's documents one by one; an archive with none is stored whole. */
  readonly save = async (file: CapturedFile): Promise<void> => {
    const archive = await expandCapturedArchive(file);
    if (archive.kind === 'kept') {
      await this.saveFile(file);
      return;
    }
    for (const member of archive.members) {
      await this.saveFile(member);
    }
    const name = file.filename ?? file.attachment.title;
    this.skipped.push(...archive.skipped.map((skip) => ({ archive: name, ...skip })));
  };

  private async saveFile(file: CapturedFile): Promise<void> {
    const { attachment } = file;
    const contentType = mediaType(file.contentType);
    const stored = await this.objects.putContent(file.bytes, {
      suffix: suffixForFormat(sniffFormat(file.bytes, contentType)),
      contentType: contentType === '' ? 'application/octet-stream' : contentType,
    });
    const content = extractedContent(
      await extractDocument(file.bytes, { contentType: file.contentType, isolate: true }),
    );
    const filename = file.filename === null ? null : sanitizeFilename(file.filename);
    const documentId = await this.store.saveIdentity({
      sourceKey: attachment.sourceKey,
      version: attachment.version,
      kind: attachment.kind,
      title: attachment.description === '' ? attachment.title : attachment.description,
      filename,
    });
    await this.documents.saveContent(
      documentId,
      {
        sha256: stored.sha256,
        storageKey: stored.key,
        sizeBytes: stored.size,
        contentType: file.contentType.slice(0, 200),
        httpStatus: null,
        filename,
      },
      content,
      1,
      this.clock.now(),
    );
    this.saved.push({ documentId, noticeId: file.noticeId });
  }
}

/** Builds one run's capture store from the injected stores. */
@Injectable()
export class CapturedFiles {
  constructor(
    private readonly store: CapturedDocumentStore,
    private readonly documents: DocumentStore,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'putContent'>,
    private readonly clock: Clock,
  ) {}

  forRun(): CapturedFileRun {
    return new CapturedFileRun(this.store, this.documents, this.objects, this.clock);
  }
}
