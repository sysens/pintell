import type { ErrorCode, StoredSearchPosition } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { expertSearches } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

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
}

/**
 * The expert searches a reading writes to (`expert_searches`). Both endings
 * are written once: a search already read is never read, billed or
 * overwritten again (`readAt is null` guards every write).
 */
export abstract class ExpertSearchStore {
  abstract find(searchId: string): Promise<PendingSearch | null>;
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

  async finish(searchId: string, reading: SearchReading, at: Date): Promise<void> {
    await this.db
      .update(expertSearches)
      .set({
        positions: [...reading.positions],
        model: reading.model,
        inputTokens: reading.inputTokens,
        outputTokens: reading.outputTokens,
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
