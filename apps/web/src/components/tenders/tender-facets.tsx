import type { TenderFacets } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Badge, Frame, FrameHeader, FramePanel, FrameTitle, type FacetOption } from '@pintell/ui';
import { SlidersHorizontalIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { countryIso2 } from '@/lib/tenders/country-codes';
import { facetLabelers } from '@/lib/tenders/facet-labels';
import { toOptions, type FacetBucket } from '@/lib/tenders/facet-options';
import { FACET_KEYS, selectedValues, type FacetKey } from '@/lib/tenders/facets';
import type { TenderQuery } from '@/lib/tenders/filters';

import { CountryFlag } from './country-flag';
import { FacetSidebar, type FacetGroupView } from './facet-sidebar';
import { MobileFilters } from './mobile-filters';

/** Country options carry their flag; every other group is text only. */
function withFlags(key: FacetKey, options: FacetOption[]): FacetOption[] {
  if (key !== 'country') {
    return options;
  }
  return options.map((option) => ({
    ...option,
    icon: <CountryFlag code={countryIso2(option.value)} className="mt-0.5" />,
  }));
}

function bucketsFor(facets: TenderFacets | null, key: FacetKey): readonly FacetBucket[] {
  if (facets === null) {
    return [];
  }
  switch (key) {
    case 'stage':
      return facets.stages;
    case 'source':
      return facets.sources;
    case 'countryGroup':
      return facets.countryGroups.map((group) => ({
        value: group.value,
        count: group.count,
        label: null,
      }));
    case 'country':
      return facets.countries;
    case 'sector':
      return facets.sectors;
    case 'category':
      // "Unclassified" is a processing state, not a sector anyone searches for.
      return facets.categories.filter((bucket) => bucket.value !== 'unknown');
    case 'subcategory':
      return facets.subcategories;
    case 'audience':
      return facets.audiences;
    case 'noticeType':
      return facets.noticeTypes;
    case 'procurementMethod':
      return facets.procurementMethods;
  }
}

/**
 * Groups the feed already fixes: it lists open opportunities in its own region
 * only. Its status shows (`feedStatus`): ticking another one opens the archive.
 */
const FIXED_BY_FOCUS: ReadonlySet<FacetKey> = new Set(['noticeType', 'countryGroup']);

/** The feed's status group: open, ticked, and closed, which the archive lists. */
function feedStatus(options: FacetOption[], closedLabel: string): FacetOption[] {
  return options.some((option) => option.value === 'closed')
    ? options
    : [...options, { value: 'closed', label: closedLabel }];
}
/** The job board lists open calls for individual consultants only. */
const FIXED_BY_JOB_BOARD: ReadonlySet<FacetKey> = new Set(['stage', 'audience']);
const NONE_FIXED: ReadonlySet<FacetKey> = new Set();

function fixedGroups(query: TenderQuery): ReadonlySet<FacetKey> {
  if (query.view === 'job_board') {
    return FIXED_BY_JOB_BOARD;
  }
  return query.focus ? FIXED_BY_FOCUS : NONE_FIXED;
}

/**
 * The facet groups for the current state; consulting-only groups appear with
 * consulting, and the groups the feed or a view fixes are left out.
 */
export async function tenderFacetGroups(
  facets: TenderFacets | null,
  query: TenderQuery,
  locale: Locale,
): Promise<FacetGroupView[]> {
  const t = await getTranslations('webTenders.facets');
  const labelers = facetLabelers(locale);
  const consulting = query.category.includes('consulting');
  const fixed = fixedGroups(query);
  return FACET_KEYS.filter((key) => consulting || (key !== 'subcategory' && key !== 'audience'))
    .filter((key) => !fixed.has(key))
    .map((key) => {
      const feed = query.focus && key === 'stage' && query.stage.length === 0;
      const selected = feed ? ['open'] : selectedValues(query, key);
      const options = toOptions(bucketsFor(facets, key), labelers[key], selected);
      return {
        key,
        title: t(key),
        selected,
        options: withFlags(
          key,
          feed ? feedStatus(options, labelers.stage('closed', null)) : options,
        ),
      };
    })
    .filter((group) => group.options.length > 0);
}

/**
 * The facet groups as the desktop sidebar (a ReUI frame) or, below `lg`, as
 * the "Filters" sheet trigger that sits in the results toolbar.
 */
export async function TenderFacetsPanel({
  facets,
  query,
  locale,
  variant,
}: {
  facets: TenderFacets | null;
  query: TenderQuery;
  locale: Locale;
  variant: 'sidebar' | 'sheet';
}) {
  const t = await getTranslations('webTenders.facets');
  const common = await getTranslations('common.action');
  const groups = await tenderFacetGroups(facets, query, locale);
  const labels = { showMore: common('showMore'), showLess: common('showLess') };
  const notice = facets === null ? t('unavailable') : undefined;
  const active = groups.reduce((sum, group) => sum + group.selected.length, 0);
  if (variant === 'sheet') {
    return (
      <MobileFilters
        title={t('title')}
        triggerLabel={t('openFilters')}
        activeCount={active}
        className="w-auto flex-1 sm:flex-none lg:hidden"
      >
        <FacetSidebar groups={groups} labels={labels} notice={notice} />
      </MobileFilters>
    );
  }
  return (
    <Frame spacing="sm">
      <FrameHeader className="flex-row items-center justify-between gap-2">
        <FrameTitle className="text-heading flex items-center gap-2 text-sm">
          <SlidersHorizontalIcon aria-hidden="true" className="text-muted-foreground size-4" />
          <h2 className="text-sm font-semibold">{t('title')}</h2>
        </FrameTitle>
        {active > 0 ? (
          <Badge variant="primary-light" radius="full" className="tabular-nums">
            {active}
          </Badge>
        ) : null}
      </FrameHeader>
      <FramePanel className="py-1">
        <FacetSidebar groups={groups} labels={labels} notice={notice} />
      </FramePanel>
    </Frame>
  );
}
