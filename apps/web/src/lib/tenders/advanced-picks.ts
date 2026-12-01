import { newest } from './facets';
import type { TenderQuery } from './filters';

/** The panel filters chosen through pickers (checklists, radios, the slider) rather than inputs. */
export const PICK_KEYS = [
  'countryGroup',
  'country',
  'countryMatch',
  'sector',
  'sectorMatch',
  'category',
  'source',
  'status',
  'authority',
  'language',
  'eligibility',
  'radar',
  'budgetMin',
  'budgetMax',
] as const satisfies readonly (keyof TenderQuery)[];

/** What the pickers hold between opening the panel and pressing "Search". */
export type AdvancedPicks = Pick<TenderQuery, (typeof PICK_KEYS)[number]>;

/** The pickers as the list state has them. */
export function picksFromQuery(query: TenderQuery): AdvancedPicks {
  return {
    countryGroup: query.countryGroup,
    country: query.country,
    countryMatch: query.countryMatch,
    sector: query.sector,
    sectorMatch: query.sectorMatch,
    category: query.category,
    source: query.source,
    status: query.status,
    authority: query.authority,
    language: query.language,
    eligibility: query.eligibility,
    radar: query.radar,
    budgetMin: query.budgetMin,
    budgetMax: query.budgetMax,
  };
}

/** Regions share the Locations list with countries; the prefix tells them apart. */
const REGION = 'region:';

export function regionValue(group: string): string {
  return `${REGION}${group}`;
}

/** The Locations field's selection: the region, if any, then the countries. */
export function locationValues(picks: AdvancedPicks): string[] {
  return picks.countryGroup === undefined
    ? [...picks.country]
    : [regionValue(picks.countryGroup), ...picks.country];
}

/**
 * A new Locations selection as picks. The region filter takes one value, so
 * ticking a second region replaces the first, as it does in the sidebar.
 */
export function withLocations(picks: AdvancedPicks, values: readonly string[]): AdvancedPicks {
  const regions = values
    .filter((value) => value.startsWith(REGION))
    .map((value) => value.slice(REGION.length));
  return {
    ...picks,
    countryGroup: newest(regions, picks.countryGroup),
    country: values.filter((value) => !value.startsWith(REGION)),
  };
}

/** Panel fields a list mode decides by itself. */
export type ModeFixedField = 'regions' | 'status' | 'eligibility';

/** The feed lists open opportunities in its own region only. */
const FIXED_BY_FOCUS: ReadonlySet<ModeFixedField> = new Set(['regions', 'status']);
/** The job board lists open calls for individual consultants only. */
const FIXED_BY_JOB_BOARD: ReadonlySet<ModeFixedField> = new Set(['status', 'eligibility']);
const NONE_FIXED: ReadonlySet<ModeFixedField> = new Set();

/** The fields hidden in the current mode, as the sidebar hides the groups the mode fixes. */
export function fixedByMode(query: TenderQuery): ReadonlySet<ModeFixedField> {
  if (query.view === 'job_board') {
    return FIXED_BY_JOB_BOARD;
  }
  return query.focus ? FIXED_BY_FOCUS : NONE_FIXED;
}
