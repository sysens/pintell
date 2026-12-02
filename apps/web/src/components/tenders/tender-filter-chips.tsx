import type { TenderFacets } from '@pintell/contracts';
import { getMessages, type Locale } from '@pintell/i18n';
import { FilterChips } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { facetLabelers } from '@/lib/tenders/facet-labels';
import { FACET_KEYS, type FacetKey } from '@/lib/tenders/facets';
import {
  tenderFilterChips,
  type ChipKey,
  type FlagChipKey,
  type ListChipKey,
  type ScalarChipKey,
} from '@/lib/tenders/filter-chips';
import { EMPTY_TENDER_QUERY, tendersHref, type TenderQuery } from '@/lib/tenders/filters';

/** The `webTenders.chips` message naming each filter that is not a facet. */
const SCALAR_LABELS = {
  q: 'query',
  projectId: 'project',
  deadlineFrom: 'deadlineFrom',
  deadlineTo: 'deadlineTo',
  publishedFrom: 'publishedFrom',
  publishedTo: 'publishedTo',
  modifiedFrom: 'modifiedFrom',
  eligibility: 'eligibility',
  radar: 'radar',
  budgetMin: 'budgetMin',
  budgetMax: 'budgetMax',
  countryMatch: 'countryMatch',
  sectorMatch: 'sectorMatch',
  status: 'status',
  language: 'language',
  authority: 'authority',
  countryContains: 'countryContains',
  noticeStatus: 'noticeStatus',
  projectTeamLead: 'teamLead',
  projectStatus: 'projectStatus',
  projectAgency: 'agency',
  projectAmountMin: 'amountMin',
  projectAmountMax: 'amountMax',
} as const satisfies Record<ScalarChipKey | ListChipKey, string>;

/** The phrase of each yes/no filter, by its value. */
const FLAG_LABELS = {
  hasDocuments: ['noDocuments', 'hasDocuments'],
  hasDeadline: ['noDeadline', 'hasDeadline'],
  hasProject: ['noProject', 'hasProject'],
} as const satisfies Record<FlagChipKey, readonly [string, string]>;

const DATE_KEYS: ReadonlySet<ChipKey> = new Set([
  'deadlineFrom',
  'deadlineTo',
  'publishedFrom',
  'publishedTo',
  'modifiedFrom',
]);
const MONEY_KEYS: ReadonlySet<ChipKey> = new Set([
  'projectAmountMin',
  'projectAmountMax',
  'budgetMin',
  'budgetMax',
]);

type Table = Readonly<Record<string, string>>;

function isFacetKey(key: ChipKey): key is FacetKey {
  return (FACET_KEYS as readonly string[]).includes(key);
}

/** The active filters above the results, each removable, with "Clear all". */
export async function TenderFilterChips({
  query,
  facets,
  locale,
}: {
  query: TenderQuery;
  facets: TenderFacets | null;
  locale: Locale;
}) {
  const t = await getTranslations('webTenders');
  const labelers = facetLabelers(locale);
  const advanced = getMessages(locale).webTenders.advanced;
  // Procurement methods travel as codes; the facets carry their published names.
  const methodNames = new Map(
    (facets?.procurementMethods ?? []).map((bucket) => [bucket.value, bucket.label]),
  );
  const lookup = (table: Table) => (value: string) => table[value] ?? value;
  const match = (value: string) => t(value === 'all' ? 'chips.matchAll' : 'chips.matchAny');
  // Values that read as a translated name rather than as typed.
  const named: Partial<Record<ChipKey, (value: string) => string>> = {
    status: lookup(advanced.statuses),
    eligibility: lookup(advanced.eligibilities),
    radar: lookup(advanced.radarLevels),
    language: (value) => upstreamLabel(locale, 'documentLanguage', value),
    countryMatch: match,
    sectorMatch: match,
    projectStatus: (value) => upstreamLabel(locale, 'status', value),
  };
  const chips = tenderFilterChips(query, {
    group: (key) => (isFacetKey(key) ? t(`facets.${key}`) : t(`chips.${SCALAR_LABELS[key]}`)),
    value: (key, value) => {
      if (isFacetKey(key)) {
        return labelers[key](
          value,
          key === 'procurementMethod' ? (methodNames.get(value) ?? null) : null,
        );
      }
      if (DATE_KEYS.has(key)) {
        return formatCalendarDate(value, locale);
      }
      if (MONEY_KEYS.has(key)) {
        return formatMoney({ amount: Number(value), currency: 'USD' }, locale);
      }
      return named[key]?.(value) ?? value;
    },
    flag: (key, value) => t(`chips.${FLAG_LABELS[key][value ? 1 : 0]}`),
    selected: (count) => t('chips.selected', { count }),
  });
  return (
    <FilterChips
      chips={chips}
      label={t('chips.label')}
      removeLabel={t('chips.remove')}
      clearAll={{
        label: t('chips.clearAll'),
        // Clearing filters keeps the view: it never moves a reader between the feed, the archive and a named list.
        href: tendersHref({
          ...EMPTY_TENDER_QUERY,
          sort: query.sort,
          focus: query.focus,
          view: query.view,
        }),
      }}
      renderLink={({ href, className, children, ...rest }) => (
        <Link href={href} className={className} aria-label={rest['aria-label']} scroll={false}>
          {children}
        </Link>
      )}
    />
  );
}
