import type { TenderSort, TenderView } from '@pintell/contracts';

import { tendersHref, type TenderQuery } from './filters';

/** The lists the segmented switch offers: the feed, the archive and the named views. */
export const LIST_MODES = ['focus', 'archive', 'forecasting', 'job_board'] as const;
export type ListMode = (typeof LIST_MODES)[number];

/** The order each view lists in when none is chosen, as `TENDER_VIEWS` documents it. */
const VIEW_SORTS: Readonly<Record<TenderView, TenderSort>> = {
  forecasting: 'published',
  job_board: 'deadline',
};

/**
 * The order the list is in: the chosen one, else the view's own, else
 * relevance for a search and publication date otherwise — the API's rule.
 */
export function effectiveSort(query: TenderQuery): TenderSort {
  if (query.sort !== undefined) {
    return query.sort;
  }
  if (query.view !== undefined) {
    return VIEW_SORTS[query.view];
  }
  return query.q === undefined ? 'published' : 'relevance';
}

/** Which list a state shows; a named view wins over the feed/archive flag. */
export function listModeOf(query: TenderQuery): ListMode {
  return query.view ?? (query.focus ? 'focus' : 'archive');
}

function inView(query: TenderQuery, view: TenderView): TenderQuery {
  // A view brings its own lifecycle, bidder type and order; filters it would
  // contradict are dropped on the way in.
  const jobBoard = view === 'job_board';
  return {
    ...query,
    view,
    focus: false,
    stage: [],
    status: [],
    audience: jobBoard ? undefined : query.audience,
    eligibility: jobBoard ? undefined : query.eligibility,
    sort: undefined,
    page: 1,
  };
}

/**
 * The list in another mode, keeping the search and every filter the mode
 * leaves meaningful. The feed fixes status, notice type and region, so those
 * are dropped on the way into it.
 */
export function listModeHref(query: TenderQuery, mode: ListMode): string {
  switch (mode) {
    case 'focus':
      return tendersHref({
        ...query,
        view: undefined,
        focus: true,
        stage: [],
        status: [],
        noticeType: [],
        countryGroup: undefined,
        page: 1,
      });
    case 'archive':
      return tendersHref({ ...query, view: undefined, focus: false, page: 1 });
    case 'forecasting':
    case 'job_board':
      return tendersHref(inView(query, mode));
  }
}
