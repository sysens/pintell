import { Injectable } from '@nestjs/common';
import type {
  DocumentFormat,
  DocumentStatus,
  ErrorCode,
  GroupWeights,
  StoredPositionConfirmation,
  StoredSearchPosition,
  TextSource,
} from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  documents,
  documentTexts,
  expertCategories,
  experts,
  expertSearches,
  expertTypeLinks,
  users,
} from '@pintell/db/schema';
import { and, desc, eq, inArray, or, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { uploader } from '../../documents/uploads.repository.js';
import type { NamedRow } from '../expert-view.js';

export interface NewSearch {
  readonly searchId: string;
  readonly documentId: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly title: string;
  readonly filename: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly format: DocumentFormat;
}

/** A search with the state of its document. */
export interface SearchRecord {
  readonly id: string;
  readonly documentId: string;
  readonly title: string;
  readonly filename: string | null;
  readonly status: DocumentStatus;
  readonly sizeBytes: number | null;
  readonly contentType: string | null;
  /** The document's refusal, as `<error code>: <reason>`; on a scan, the state of its transcription. */
  readonly lastError: string | null;
  /** Where the document's text comes from; null while it holds none. */
  readonly textSource: TextSource | null;
  /** A transcription that left pages out. */
  readonly textIncomplete: boolean;
  readonly readAt: Date | null;
  readonly failureCode: ErrorCode | null;
  readonly positions: readonly StoredSearchPosition[];
  /** The Data Sheet's weights of the sub-criteria experts are scored on; null where none are stated. */
  readonly groupWeights: GroupWeights | null;
  /** What members confirmed of each position, by position id. */
  readonly confirmations: Readonly<Record<string, StoredPositionConfirmation>>;
  readonly createdAt: Date;
}

/** A seat of the directory (`expert_categories`). */
export interface SeatRow extends NamedRow {
  readonly id: string;
  readonly slug: string;
}

/** The text row of the search's document, for the scalar reads below. */
const textRow = sql`${documentTexts} where ${documentTexts.documentId} = ${documents.id}`;

const RECORD = {
  id: expertSearches.id,
  documentId: expertSearches.documentId,
  title: expertSearches.title,
  filename: documents.filename,
  status: documents.status,
  sizeBytes: documents.sizeBytes,
  contentType: documents.contentType,
  lastError: documents.lastError,
  textSource: sql<TextSource | null>`(select ${documentTexts.source} from ${textRow})`,
  textIncomplete: sql<boolean>`coalesce((select jsonb_array_length(${documentTexts.transcription} -> 'missingPages') > 0 from ${textRow}), false)`,
  readAt: expertSearches.readAt,
  failureCode: expertSearches.failureCode,
  positions: expertSearches.positions,
  confirmations: expertSearches.confirmations,
  groupWeights: expertSearches.groupWeights,
  createdAt: expertSearches.createdAt,
};

/** The expert searches of one organization. Every read and write names the owner. */
@Injectable()
export class ExpertSearchesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /**
   * The search and the document it will read: an owned row awaiting its
   * bytes, linked to no notice. Filed as Terms of Reference, the kind the
   * reading treats as a tender's own requirements whatever the file is called.
   */
  async create(input: NewSearch, executor: Executor): Promise<void> {
    await executor.insert(documents).values({
      id: input.documentId,
      kind: 'tor',
      origin: 'uploaded',
      ownerOrganizationId: input.organizationId,
      uploadedByUserId: uploader(input.userId),
      status: 'awaiting_upload',
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      filename: input.filename,
      title: input.filename,
      format: input.format,
    });
    await executor.insert(expertSearches).values({
      id: input.searchId,
      organizationId: input.organizationId,
      documentId: input.documentId,
      createdByUserId: uploader(input.userId),
      title: input.title,
    });
  }

  /** The organization's search, or null (another organization's is never found). */
  async find(searchId: string, organizationId: string): Promise<SearchRecord | null> {
    const [row] = await this.database.db
      .select(RECORD)
      .from(expertSearches)
      .innerJoin(documents, eq(documents.id, expertSearches.documentId))
      .where(
        and(eq(expertSearches.id, searchId), eq(expertSearches.organizationId, organizationId)),
      )
      .limit(1);
    return row ?? null;
  }

  /** The organization's searches, newest first. */
  list(organizationId: string, limit: number): Promise<SearchRecord[]> {
    return this.database.db
      .select(RECORD)
      .from(expertSearches)
      .innerJoin(documents, eq(documents.id, expertSearches.documentId))
      .where(eq(expertSearches.organizationId, organizationId))
      .orderBy(desc(expertSearches.createdAt), desc(expertSearches.id))
      .limit(limit);
  }

  /**
   * Keeps what a member confirmed of one position, beside the others'. One
   * statement, so two members confirming two positions at once both stand.
   */
  async confirm(
    searchId: string,
    organizationId: string,
    positionId: string,
    confirmation: StoredPositionConfirmation,
  ): Promise<void> {
    await this.database.db
      .update(expertSearches)
      .set({
        confirmations: sql`${expertSearches.confirmations} || jsonb_build_object(${positionId}::text, ${JSON.stringify(confirmation)}::jsonb)`,
      })
      .where(
        and(eq(expertSearches.id, searchId), eq(expertSearches.organizationId, organizationId)),
      );
  }

  /** The names of `userIds` that have one. */
  async userNames(userIds: readonly string[]): Promise<Map<string, string>> {
    if (userIds.length === 0) {
      return new Map();
    }
    const rows = await this.database.db
      .select({ id: users.id, fullName: users.fullName, email: users.email })
      .from(users)
      .where(inArray(users.id, [...userIds]));
    return new Map(
      rows.flatMap((row) => {
        const name = [row.fullName, row.email]
          .map((value) => value?.trim() ?? '')
          .find((value) => value !== '');
        return name === undefined ? [] : [[row.id, name] as const];
      }),
    );
  }

  /** The active directory seats among `slugs`. */
  seats(slugs: readonly string[]): Promise<SeatRow[]> {
    if (slugs.length === 0) {
      return Promise.resolve([]);
    }
    return this.database.db
      .select({
        id: expertCategories.id,
        slug: expertCategories.slug,
        nameEn: expertCategories.nameEn,
        nameUz: expertCategories.nameUz,
        nameRu: expertCategories.nameRu,
      })
      .from(expertCategories)
      .where(and(inArray(expertCategories.slug, [...slugs]), eq(expertCategories.isActive, true)));
  }
}

/**
 * Who fills a position: the experts filed under its seats (its own and the
 * related ones, domain `seatsFilling`), and those who work in a taxonomy role
 * filed beside them (domain `rolesForSeat`).
 */
export function seatCandidates(categoryIds: readonly string[], roleSlugs: readonly string[]): SQL {
  const seated = inArray(experts.categoryId, [...categoryIds]);
  if (roleSlugs.length === 0) {
    return seated;
  }
  const inRole = sql`exists (select 1 from ${expertTypeLinks} where ${expertTypeLinks.expertId} = ${experts.id} and ${inArray(expertTypeLinks.typeSlug, [...roleSlugs])})`;
  return or(seated, inRole) ?? seated;
}
