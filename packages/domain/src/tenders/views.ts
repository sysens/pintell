import type { TenderFilters, TenderSort, TenderView } from '@pintell/contracts';

interface ViewPreset {
  readonly filters: Pick<TenderFilters, 'kind' | 'audience' | 'stage'>;
  /** The order the view lists in when the request names none. */
  readonly sort: TenderSort;
}

/** What each named list shows (`TENDER_VIEWS`); an explicit filter overrides its own. */
export const TENDER_VIEW_PRESETS: Readonly<Record<TenderView, ViewPreset>> = {
  forecasting: { filters: { kind: ['upcoming', 'potential'] }, sort: 'published' },
  job_board: {
    filters: { kind: ['current'], audience: 'individual', stage: ['open'] },
    sort: 'deadline',
  },
};

/** The request's filters with its view's filled in where the request says nothing. */
export function withTenderView(filters: TenderFilters): Omit<TenderFilters, 'view'> {
  const { view, ...rest } = filters;
  return view === undefined ? rest : { ...TENDER_VIEW_PRESETS[view].filters, ...rest };
}

/** The order for a list: the request's own, else its view's, else the builder's default. */
export function tenderListSort(
  sort: TenderSort | undefined,
  view: TenderView | undefined,
): TenderSort | undefined {
  return sort ?? (view === undefined ? undefined : TENDER_VIEW_PRESETS[view].sort);
}
