import type { Database } from '@pintell/db';
import { documents, noticeDocuments } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';

/** A document taken out of a harvested archive, as its row records it. */
export interface ArchiveMemberRow {
  /** `harvest:<archive id>!/<path>`: the archive it came from stays recoverable. */
  readonly sourceKey: string;
  /** The archive's SHA-256: a changed archive is a new version of every member. */
  readonly version: string;
  readonly title: string;
  readonly filename: string | null;
}

/** The rows of the documents read out of a mirrored archive, kept apart for tests. */
export abstract class ArchiveMemberStore {
  /**
   * The member's row, created or refreshed with its archive's kind, and linked
   * to every notice that links the archive, as the archive is; returns its id.
   */
  abstract save(archiveId: string, member: ArchiveMemberRow): Promise<string>;
}

@Injectable()
export class DrizzleArchiveMemberStore extends ArchiveMemberStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async save(archiveId: string, member: ArchiveMemberRow): Promise<string> {
    return this.db.transaction(async (tx) => {
      const [archive] = await tx
        .select({ kind: documents.kind })
        .from(documents)
        .where(eq(documents.id, archiveId));
      if (archive === undefined) {
        throw new Error(`archive ${archiveId} has no row`);
      }
      const set = {
        sourceVersion: member.version,
        kind: archive.kind,
        title: member.title,
        ...(member.filename === null ? {} : { filename: member.filename }),
      };
      // Captured: public like a mirrored row, but with no URL to fetch again.
      const [row] = await tx
        .insert(documents)
        .values({ ...set, origin: 'captured', sourceKey: member.sourceKey })
        .onConflictDoUpdate({ target: documents.sourceKey, set })
        .returning({ id: documents.id });
      if (row === undefined) {
        throw new Error(`archive member ${member.sourceKey} was not written`);
      }
      const links = await tx
        .select({
          noticeId: noticeDocuments.noticeId,
          kind: noticeDocuments.kind,
          linkText: noticeDocuments.linkText,
        })
        .from(noticeDocuments)
        .where(eq(noticeDocuments.documentId, archiveId));
      if (links.length > 0) {
        await tx
          .insert(noticeDocuments)
          .values(links.map((link) => ({ ...link, documentId: row.id })))
          .onConflictDoNothing();
      }
      return row.id;
    });
  }
}
