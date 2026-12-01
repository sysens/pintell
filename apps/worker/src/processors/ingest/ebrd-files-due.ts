import { ebrdDisplayId } from '@pintell/sources/ebrd';

import type { EbrdOpenNotice } from './ebrd-files-store.js';

/** A notice's exercise is read again this long after it was last read: addenda replace files. */
export const EBRD_FILES_RECHECK_MS = 24 * 3_600_000;
/** Exercises read in one run at most; the rest wait for the next tick. */
export const EBRD_FILES_PER_RUN = 40;

/** A notice whose exercise this run reads, with the id its public ECEPP page is addressed by. */
export interface DueEbrdNotice extends EbrdOpenNotice {
  readonly displayId: string;
}

export interface DueSelection {
  readonly due: readonly DueEbrdNotice[];
  /** Asked for by id but not an open ECEPP notice. */
  readonly unknown: readonly string[];
}

/**
 * An ECEPP notice's id is `EBRD-<displayNoticeId>`. EBRD's own website lists
 * notices of its own (`EBRD-COM-…`): those have no exercise behind a sign-in.
 */
export function eceppDisplayId(noticeId: string): string | null {
  const displayId = ebrdDisplayId(noticeId);
  return /^\d{5,12}$/u.test(displayId) ? displayId : null;
}

/**
 * Which open notices this run reads. Asked for by id: exactly those, whenever
 * they were last read. Otherwise a notice never read first (soonest deadline
 * first, the order `open` arrives in), then the ones read longest ago, once
 * `recheckMs` has passed.
 */
export function dueEbrdNotices(
  open: readonly EbrdOpenNotice[],
  checked: ReadonlyMap<string, Date>,
  now: Date,
  options: {
    readonly noticeIds?: readonly string[];
    readonly recheckMs?: number;
    readonly limit?: number;
  } = {},
): DueSelection {
  const limit = options.limit ?? EBRD_FILES_PER_RUN;
  const ecepp = new Map<string, DueEbrdNotice>();
  for (const notice of open) {
    const displayId = eceppDisplayId(notice.id);
    if (displayId !== null) ecepp.set(notice.id, { ...notice, displayId });
  }
  if (options.noticeIds !== undefined) {
    const asked = [...new Set(options.noticeIds)];
    return {
      due: asked.flatMap((id) => {
        const notice = ecepp.get(id);
        return notice === undefined ? [] : [notice];
      }),
      unknown: asked.filter((id) => !ecepp.has(id)),
    };
  }
  const staleBefore = now.getTime() - (options.recheckMs ?? EBRD_FILES_RECHECK_MS);
  const never: DueEbrdNotice[] = [];
  const stale: (readonly [number, DueEbrdNotice])[] = [];
  for (const notice of ecepp.values()) {
    const at = checked.get(notice.id)?.getTime();
    if (at === undefined) {
      never.push(notice);
    } else if (at <= staleBefore) {
      stale.push([at, notice]);
    }
  }
  stale.sort(([left], [right]) => left - right);
  const due = [...never, ...stale.map(([, notice]) => notice)].slice(0, limit);
  return { due, unknown: [] };
}
