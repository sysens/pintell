import type { CategorySource, TenderCategory } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { isOpportunityNotice, notices } from '@pintell/db/schema';
import { chunkId } from '@pintell/documents/chunking';
import { ChunkIndexer } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  arrayOverlaps,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type { CategoryColumns } from '../shared/category-block.js';

/** What classification reads about a notice. */
export interface ClassifiableNotice {
  readonly id: string;
  readonly noticeType: string | null;
  readonly title: string | null;
  readonly projectName: string | null;
  readonly country: string | null;
  readonly procurementGroup: string | null;
  readonly procurementMethodCode: string | null;
  readonly procurementMethodName: string | null;
  readonly bodyHtml: string | null;
  readonly category: TenderCategory;
  readonly categorySource: CategorySource | null;
  readonly categoryConfidence: number | null;
  /**
   * An open opportunity of the focus group (legacy `.focus()`): the only
   * notices the model is ever asked about, so paid calls follow product value
   * rather than archive size.
   */
  readonly inFocusFeed: boolean;
}

export type ClassifyScope = 'pending' | 'archive' | 'reclassify';

export interface ClassifySelection {
  readonly scope: ClassifyScope;
  readonly limit: number;
  readonly now: Date;
  /** Canonical focus members; null when the group is unknown (then nothing is in the feed). */
  readonly members: readonly string[] | null;
  /** With AI on, unsure rule labels of the focus feed are pending too. */
  readonly aiEnabled: boolean;
  readonly threshold: number;
  /** A keyset walk in id order from past this id; null for the rotation order. */
  readonly afterId: string | null;
  readonly keyset: boolean;
}

export abstract class ClassifyStore {
  abstract select(selection: ClassifySelection): Promise<ClassifiableNotice[]>;
  abstract byIds(
    ids: readonly string[],
    now: Date,
    members: readonly string[] | null,
  ): Promise<ClassifiableNotice[]>;
  /**
   * Writes the category block unless the row became protected meanwhile (an
   * operator labelled it while the model was thinking); false when skipped.
   */
  abstract save(id: string, columns: CategoryColumns): Promise<boolean>;
  /** Copies (re)classifications onto indexed chunks (their filter columns); returns rows changed. */
  abstract stampClassification(ids: readonly string[]): Promise<number>;
}

/** Labels the rules may write over: never read, or the rules' own. */
const OVERWRITABLE = or(isNull(notices.categorySource), eq(notices.categorySource, 'rules'));

function openOpportunity(now: Date): SQL {
  return sql`${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)}`;
}

function focusFeed(now: Date, members: readonly string[] | null): SQL {
  if (members === null) {
    return sql`false`;
  }
  const inGroup = or(
    inArray(notices.country, [...members]),
    arrayOverlaps(notices.countries, [...members]),
  );
  return sql`${openOpportunity(now)} and ${inGroup}`;
}

function columns(now: Date, members: readonly string[] | null) {
  return {
    id: notices.id,
    noticeType: notices.noticeType,
    title: notices.title,
    projectName: notices.projectName,
    country: notices.country,
    procurementGroup: notices.procurementGroup,
    procurementMethodCode: notices.procurementMethodCode,
    procurementMethodName: notices.procurementMethodName,
    bodyHtml: notices.bodyHtml,
    category: notices.category,
    categorySource: notices.categorySource,
    categoryConfidence: notices.categoryConfidence,
    inFocusFeed: sql<boolean>`coalesce(${focusFeed(now, members)}, false)`.mapWith(Boolean),
  };
}

/**
 * The rows each scope reads (legacy `enrich_tenders`):
 * - `pending`: open opportunities the rules never read, plus, with AI on, the
 *   focus feed's rows the rules could not settle;
 * - `archive`: every notice still `unknown` that the rules may write;
 * - `reclassify`: every row the rules may write, whatever it says now.
 */
export function scopeCondition(selection: ClassifySelection): SQL | undefined {
  switch (selection.scope) {
    case 'pending': {
      const neverRead = isNull(notices.categoryUpdatedAt);
      const unsure = and(
        focusFeed(selection.now, selection.members),
        or(
          isNull(notices.categorySource),
          and(
            eq(notices.categorySource, 'rules'),
            lt(notices.categoryConfidence, selection.threshold),
          ),
        ),
      );
      return and(
        openOpportunity(selection.now),
        selection.aiEnabled ? or(neverRead, unsure) : neverRead,
      );
    }
    case 'archive':
      return and(eq(notices.category, 'unknown'), OVERWRITABLE);
    case 'reclassify':
      return OVERWRITABLE;
  }
}

@Injectable()
export class DrizzleClassifyStore extends ClassifyStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async select(selection: ClassifySelection): Promise<ClassifiableNotice[]> {
    const query = this.db
      .select(columns(selection.now, selection.members))
      .from(notices)
      .where(
        and(
          scopeCondition(selection),
          selection.afterId === null ? undefined : gt(notices.id, selection.afterId),
        ),
      );
    // Rotation by category_updated_at keeps a batch of stubborn rows from
    // starving the rest; a walk over the whole mirror goes by id instead, so
    // each batch resumes exactly where the last one stopped.
    return selection.keyset
      ? query.orderBy(notices.id).limit(selection.limit)
      : query
          .orderBy(sql`${notices.categoryUpdatedAt} asc nulls first`, notices.id)
          .limit(selection.limit);
  }

  async byIds(
    ids: readonly string[],
    now: Date,
    members: readonly string[] | null,
  ): Promise<ClassifiableNotice[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.db
      .select(columns(now, members))
      .from(notices)
      .where(inArray(notices.id, [...ids]));
  }

  stampClassification(ids: readonly string[]): Promise<number> {
    return new ChunkIndexer(this.db, { chunkId }).stampClassification(ids);
  }

  async save(id: string, columns: CategoryColumns): Promise<boolean> {
    const updated = await this.db
      .update(notices)
      .set(columns)
      .where(and(eq(notices.id, id), OVERWRITABLE))
      .returning({ id: notices.id });
    return updated.length > 0;
  }
}
