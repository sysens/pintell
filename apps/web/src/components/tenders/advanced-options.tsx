import 'server-only';

import {
  NOTICE_SOURCES,
  SECTORS,
  TENDER_CATEGORIES,
  type TenderFacets,
  type TenderStatus,
} from '@pintell/contracts';
import { getMessages, type Locale } from '@pintell/i18n';
import type { MultiSelectOption } from '@pintell/ui';

import { upstreamLabel } from '@/lib/i18n/upstream';
import { regionValue } from '@/lib/tenders/advanced-picks';
import { countryIso2 } from '@/lib/tenders/country-codes';
import { facetLabelers, type FacetLabeler } from '@/lib/tenders/facet-labels';
import { toOptions, type FacetBucket } from '@/lib/tenders/facet-options';
import type { TenderQuery } from '@/lib/tenders/filters';

import type { AdvancedOptions } from './advanced-fields';
import { CountryFlag } from './country-flag';

/** The status picker's two groups: early intelligence first, then the procurement itself. */
const STATUS_GROUPS = {
  earlyIntelligence: ['pipeline'],
  procurement: ['forecast', 'open', 'closed', 'awarded'],
} as const satisfies Record<string, readonly TenderStatus[]>;

type Table = Readonly<Record<string, string>>;

function lookup(table: Table): FacetLabeler {
  return (value) => table[value] ?? value;
}

/**
 * A closed vocabulary's options: counted from the facets when they loaded,
 * otherwise every value uncounted, so the picker still works without them.
 */
function vocabulary(
  buckets: readonly FacetBucket[] | undefined,
  values: readonly string[],
  label: FacetLabeler,
  selected: readonly string[],
): MultiSelectOption[] {
  return buckets === undefined
    ? values.map((value) => ({ value, label: label(value, null) }))
    : toOptions(buckets, label, selected);
}

/**
 * The advanced panel's choices under the current filters: regions and
 * countries (with flags), sectors, categories under their procurement names
 * (goods, works, consulting and non-consulting services), funding agencies,
 * statuses and notice languages.
 */
export function advancedFilterOptions(
  facets: TenderFacets | null,
  query: TenderQuery,
  locale: Locale,
): AdvancedOptions {
  const labelers = facetLabelers(locale);
  const { enums, webTenders } = getMessages(locale);
  const { advanced } = webTenders;
  const categoryNames: Table = { ...enums.category, ...advanced.categories };
  const regions = toOptions(
    (facets?.countryGroups ?? []).map((group) => ({ ...group, label: null })),
    labelers.countryGroup,
    query.countryGroup === undefined ? [] : [query.countryGroup],
  ).map((option) => ({ ...option, value: regionValue(option.value) }));
  const countries = toOptions(facets?.countries ?? [], labelers.country, query.country).map(
    (option) => ({
      ...option,
      icon: <CountryFlag code={countryIso2(option.value)} className="mt-0.5" />,
    }),
  );
  const status = (value: TenderStatus) => ({ value, label: advanced.statuses[value] });
  return {
    regions,
    countries,
    sectors: vocabulary(facets?.sectors, SECTORS, labelers.sector, query.sector),
    categories: vocabulary(
      // "Unclassified" is a processing state, not a category anyone searches for.
      facets?.categories.filter((bucket) => bucket.value !== 'unknown'),
      TENDER_CATEGORIES.filter((value) => value !== 'unknown'),
      lookup(categoryNames),
      query.category,
    ),
    sources: vocabulary(facets?.sources, NOTICE_SOURCES, lookup(enums.source), query.source),
    statuses: [
      {
        heading: advanced.groups.earlyIntelligence,
        options: STATUS_GROUPS.earlyIntelligence.map(status),
      },
      { heading: advanced.groups.procurement, options: STATUS_GROUPS.procurement.map(status) },
    ],
    languages: toOptions(
      facets?.languages ?? [],
      (value, upstream) => upstreamLabel(locale, 'documentLanguage', upstream ?? value),
      query.language,
    ),
  };
}
