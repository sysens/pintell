import type { ErrorCode, GroupWeights, StoredSearchPosition } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { documents, expertSearches } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { DATABASE } from '../../infra/tokens.js';

/** An expert search as the reading needs it. */
export interface PendingSearch {
  readonly id: string;
  readonly organizationId: string;
  readonly documentId: string;
  /** Null until a reading ended, one way or the other. */
  readonly readAt: Date | null;
}

/** What a finished reading leaves on the search. */
export interface SearchReading {
  readonly positions: readonly StoredSearchPosition[];
  readonly model: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** The Data Sheet's weights of the sub-criteria experts are scored on; null where none are stated. */
  readonly groupWeights: GroupWeights | null;
}

/** A reading the organization already has of the very same file, under another search. */
export interface EarlierReading {
  readonly searchId: string;
  readonly positions: readonly StoredSearchPosition[];
  readonly model: string | null;
}

/**
 * The expert searches a reading writes to (`expert_searches`). Both endings
 * are written once: a search already read is never read, billed or
 * overwritten again (`readAt is null` guards every write).
 */
export abstract class ExpertSearchStore {
  abstract find(searchId: string): Promise<PendingSearch | null>;
  /**
   * The latest reading that found positions in a file with the same bytes
   * (`documents.sha256`) as this search's document, by another search of the
   * same organization; null when there is none. Never another organization's:
   * an upload is its organization's own.
   */
  abstract earlierReading(search: PendingSearch): Promise<EarlierReading | null>;
  abstract finish(searchId: string, reading: SearchReading, at: Date): Promise<void>;
  abstract fail(searchId: string, code: ErrorCode, at: Date): Promise<void>;
}

@Injectable()
export class DrizzleExpertSearchStore extends ExpertSearchStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async find(searchId: string): Promise<PendingSearch | null> {
    const [row] = await this.db
      .select({
        id: expertSearches.id,
        organizationId: expertSearches.organizationId,
        documentId: expertSearches.documentId,
        readAt: expertSearches.readAt,
      })
      .from(expertSearches)
      .where(eq(expertSearches.id, searchId));
    return row ?? null;
  }

  async earlierReading(search: PendingSearch): Promise<EarlierReading | null> {
    const earlier = alias(documents, 'earlier_document');
    const [row] = await this.db
      .select({
        searchId: expertSearches.id,
        positions: expertSearches.positions,
        model: expertSearches.model,
      })
      .from(expertSearches)
      .innerJoin(earlier, eq(earlier.id, expertSearches.documentId))
      .innerJoin(documents, eq(documents.id, search.documentId))
      .where(
        and(
          eq(expertSearches.organizationId, search.organizationId),
          ne(expertSearches.id, search.id),
          isNotNull(expertSearches.readAt),
          isNull(expertSearches.failureCode),
          sql`jsonb_array_length(${expertSearches.positions}) > 0`,
          isNotNull(documents.sha256),
          eq(earlier.sha256, documents.sha256),
        ),
      )
      .orderBy(desc(expertSearches.readAt))
      .limit(1);
    return row ?? null;
  }

  async finish(searchId: string, reading: SearchReading, at: Date): Promise<void> {
    await this.db
      .update(expertSearches)
      .set({
        positions: [...reading.positions],
        model: reading.model,
        inputTokens: reading.inputTokens,
        outputTokens: reading.outputTokens,
        groupWeights: reading.groupWeights,
        failureCode: null,
        readAt: at,
      })
      .where(and(eq(expertSearches.id, searchId), isNull(expertSearches.readAt)));
  }

  async fail(searchId: string, code: ErrorCode, at: Date): Promise<void> {
    await this.db
      .update(expertSearches)
      .set({ failureCode: code, readAt: at })
      .where(and(eq(expertSearches.id, searchId), isNull(expertSearches.readAt)));
  }
}
