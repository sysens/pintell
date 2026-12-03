import {
  type ChatRecord,
  currentNoticeRecord,
  noticeBrief,
  OPEN_TENDER_SAMPLE,
  openTendersRecord,
} from '@pintell/ai/chat';
import { ensureError, opportunityDetailsSchema, type TenderCategory } from '@pintell/contracts';
import { type Executor, isOpenOpportunity, notices } from '@pintell/db';
import { DEFAULT_COUNTRY_GROUP, groupCountries, isActionable } from '@pintell/domain/tenders';
import { and, arrayOverlaps, asc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';

/**
 * Facts from our own tables that a chat answer may cite (parity L-36): live
 * rows, never embedded. Retrieval cannot answer "which tenders are open
 * today" — that is a question about rows — and the legacy's uncitable context
 * block made the model answer correctly and cite whichever passage was
 * nearest. The citation is the row. The content is columns copied verbatim,
 * shaped by the ai package's record builders, so nothing here can be an
 * invented procurement fact.
 */

export interface OpenTendersQueryInput {
  now: Date;
  /** Null: every country. */
  countries: readonly string[] | null;
  category?: TenderCategory;
  limit: number;
}

/**
 * The public feed's predicates — an opportunity, deadline not passed (the
 * resolved instant, never the published date), already published — so the
 * count in a reply cannot drift from the tender list. The window count is
 * taken before LIMIT: one query for the total and the soonest rows.
 */
export function openTendersQuery(db: Executor, input: OpenTendersQueryInput) {
  const today = input.now.toISOString().slice(0, 10);
  const countries = input.countries === null ? [] : [...input.countries];
  return db
    .select({
      noticeId: notices.id,
      title: notices.title,
      projectName: notices.projectName,
      country: notices.country,
      deadlineAt: notices.deadlineAt,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(notices)
    .where(
      and(
        isOpenOpportunity(input.now),
        or(isNull(notices.noticeDate), lte(notices.noticeDate, today)),
        input.countries === null
          ? undefined
          : or(inArray(notices.country, countries), arrayOverlaps(notices.countries, countries)),
        input.category === undefined ? undefined : eq(notices.category, input.category),
      ),
    )
    .orderBy(asc(notices.deadlineAt), asc(notices.id))
    .limit(input.limit);
}

export function currentNoticeQuery(db: Executor, noticeId: string) {
  return db
    .select({
      noticeId: notices.id,
      title: notices.title,
      projectName: notices.projectName,
      country: notices.country,
      countries: notices.countries,
      opportunity: notices.opportunity,
      noticeType: notices.noticeType,
      noticeStatus: notices.noticeStatus,
      deadlineAt: notices.deadlineAt,
    })
    .from(notices)
    .where(eq(notices.id, noticeId))
    .limit(1);
}

/** The primary country first, then the others the notice covers, each once. */
export function noticeCountries(country: string | null, countries: readonly string[]): string[] {
  return [...new Set([country, ...countries].filter((name): name is string => name !== null))];
}

/** The default deadline form in a record: unambiguous, zone stated, no locale. */
export function formatDeadlineUtc(deadlineAt: Date): string {
  return `${deadlineAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export interface RecordSourcesOptions {
  /** The focus region the open-tenders record counts, as the public feed does; null for every country. */
  countryGroup?: string | null;
  /** Where the full list lives, quoted in the record. */
  searchPath?: string;
  formatDeadline?: (deadlineAt: Date) => string;
  now?: () => Date;
}

export interface ChatRecords {
  records: ChatRecord[];
  /**
   * Lookups that failed. Records are optional to an answer, so a failure costs
   * the record, not the reply — and is handed back for the caller's log
   * rather than swallowed.
   */
  errors: Error[];
}

export class RecordSources {
  private readonly countries: readonly string[] | null;
  private readonly formatDeadline: (deadlineAt: Date) => string;
  private readonly now: () => Date;

  constructor(
    private readonly db: Executor,
    private readonly options: RecordSourcesOptions = {},
  ) {
    const group = options.countryGroup === undefined ? DEFAULT_COUNTRY_GROUP : options.countryGroup;
    if (group === null) {
      this.countries = null;
    } else {
      const members = groupCountries(group);
      if (members === null) {
        // An unknown group contains nothing; a record saying "0 tenders are
        // open" because of a typo in configuration would be a false fact.
        throw new RangeError(`Unknown country group: ${group}`);
      }
      this.countries = members;
    }
    this.formatDeadline = options.formatDeadline ?? formatDeadlineUtc;
    this.now = options.now ?? (() => new Date());
  }

  /** The tender the reader has open, so "when does it close?" has a citable answer. */
  async currentNotice(noticeId: string): Promise<ChatRecord | null> {
    const [row] = await currentNoticeQuery(this.db, noticeId);
    if (row === undefined) {
      return null;
    }
    // The JSONB is validated on write; a row that no longer parses loses its
    // brief, not the record.
    const opportunity = opportunityDetailsSchema.safeParse(row.opportunity);
    return currentNoticeRecord({
      noticeId: row.noticeId,
      title: row.title ?? row.projectName ?? row.noticeId,
      countries: noticeCountries(row.country, row.countries),
      brief: noticeBrief(opportunity.success ? opportunity.data : null),
      noticeType: row.noticeType ?? 'not stated',
      deadline: row.deadlineAt === null ? null : this.formatDeadline(row.deadlineAt),
      open: isActionable(
        { noticeType: row.noticeType, deadlineAt: row.deadlineAt, noticeStatus: row.noticeStatus },
        this.now(),
      ),
    });
  }

  /**
   * "N tenders are open" and the soonest closing, in the reader's category when
   * one is set. A regional count also takes the worldwide one, so the record
   * can say which is which.
   */
  async openTenders(options: { category?: TenderCategory } = {}): Promise<ChatRecord | null> {
    const now = this.now();
    const query = (countries: readonly string[] | null, limit: number) =>
      openTendersQuery(this.db, { now, countries, category: options.category, limit });
    const [rows, worldwide] = await Promise.all([
      query(this.countries, OPEN_TENDER_SAMPLE),
      this.countries === null ? Promise.resolve(null) : query(null, 1),
    ]);
    const total = rows[0]?.total ?? 0;
    const scope =
      this.countries === null
        ? null
        : { countries: this.countries, worldwideTotal: worldwide?.[0]?.total ?? null };
    return openTendersRecord(
      total,
      rows.flatMap((row) =>
        row.deadlineAt === null
          ? []
          : [
              {
                noticeId: row.noticeId,
                title: row.title ?? row.projectName ?? row.noticeId,
                country: row.country ?? 'not stated',
                deadline: this.formatDeadline(row.deadlineAt),
              },
            ],
      ),
      this.options.searchPath,
      scope,
    );
  }

  /**
   * The records for one chat turn: the open notice (when scoped) first, then
   * the open tenders. Appended after the passages by the caller, and after any
   * rerank — a row was not retrieved by similarity.
   */
  async forChat(scope: {
    noticeId: string | null;
    category?: TenderCategory;
  }): Promise<ChatRecords> {
    const lookups: Promise<ChatRecord | null>[] = [
      scope.noticeId === null ? Promise.resolve(null) : this.currentNotice(scope.noticeId),
      this.openTenders({ category: scope.category }),
    ];
    const settled = await Promise.allSettled(lookups);
    const records: ChatRecord[] = [];
    const errors: Error[] = [];
    for (const outcome of settled) {
      if (outcome.status === 'rejected') {
        errors.push(ensureError(outcome.reason));
      } else if (outcome.value !== null) {
        records.push(outcome.value);
      }
    }
    return { records, errors };
  }
}
