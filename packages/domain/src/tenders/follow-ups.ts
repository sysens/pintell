import { isAward, isFocus, isOpportunity } from './focus.js';

/** The facts follow-up planning needs about a notice just written. */
export interface WrittenNotice {
  readonly id: string;
  readonly noticeType: string | null;
  readonly deadlineAt: Date | null;
  /** The issuer's status; a closed or cancelled notice is not a focus opportunity. */
  readonly noticeStatus?: string | null;
  readonly publishedOn: string | null;
  readonly countries: readonly string[];
  readonly hasBody: boolean;
}

/** The worker switches follow-ups depend on (the API reads the same variables). */
export interface FollowUpFlags {
  readonly harvest: boolean;
  readonly indexing: boolean;
  readonly focusCountryGroup: string;
}

/** Work a notice write hands on, decided from what it wrote. */
export interface NoticeFollowUps {
  /** An award notice arrived or changed: parse it now, not at the next sweep. */
  readonly parseAwards: boolean;
  /** An opportunity with a body arrived or changed: its links may lead to a ToR. */
  readonly discoverLinks: boolean;
  /** New notices exist: `instant` saved searches are due. */
  readonly instantDigest: boolean;
  readonly indexNoticeIds: readonly string[];
  /**
   * New open opportunities in the focus group: read their requirements now.
   * Always planned — the free rule layer reads every one; the worker adds the
   * model layers only when automatic extraction is on or an organization asked.
   */
  readonly extractNoticeIds: readonly string[];
  /**
   * Notices whose direction nobody set: classify them now. A sync classifies
   * with the rules as it writes, so it leaves this empty; an operator's
   * notice left unclassified is read at once rather than at the next sweep.
   */
  readonly classifyNoticeIds: readonly string[];
}

/**
 * Pure: the follow-ups for a set of writes, the same for a bank sync and an
 * operator's hand-entered notice. Indexing is only planned when its flag is
 * on; extraction always is, and its paid layers are the worker's decision. The
 * periodic sweeps are the safety net for anything a follow-up misses.
 */
export function planNoticeFollowUps(
  written: {
    readonly created: readonly WrittenNotice[];
    readonly updated: readonly WrittenNotice[];
    readonly unclassified?: readonly string[];
  },
  context: { readonly now: Date; readonly flags: FollowUpFlags },
): NoticeFollowUps {
  const { created, updated } = written;
  const { flags, now } = context;
  const touched = [...created, ...updated];
  const focus = (notice: WrittenNotice): boolean =>
    isFocus(
      {
        noticeType: notice.noticeType,
        deadlineAt: notice.deadlineAt,
        noticeStatus: notice.noticeStatus ?? null,
        publishedOn: notice.publishedOn,
        countries: notice.countries,
      },
      now,
      flags.focusCountryGroup,
    );
  return {
    parseAwards: touched.some((notice) => isAward(notice.noticeType)),
    discoverLinks:
      flags.harvest && touched.some((notice) => notice.hasBody && isOpportunity(notice.noticeType)),
    instantDigest: created.length > 0,
    indexNoticeIds: flags.indexing ? [...new Set(touched.map((notice) => notice.id))] : [],
    extractNoticeIds: [...new Set(created.filter(focus).map((notice) => notice.id))],
    classifyNoticeIds: [...new Set(written.unclassified ?? [])],
  };
}
