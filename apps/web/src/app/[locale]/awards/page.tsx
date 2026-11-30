import { MAX_PAGE, type TenderFacets } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { EmptyState, PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AwardFilterChips, AwardFilters } from '@/components/awards/award-filters';
import { AwardColumns, AwardRow } from '@/components/awards/award-row';
import { ListPagination } from '@/components/common/list-pagination';
import { MembersOnly } from '@/components/common/members-only';
import { Container } from '@/components/layout/container';
import { FilterSidebar } from '@/components/market/filter-sidebar';
import { ListSearch } from '@/components/market/list-search';
import { ResultsBar } from '@/components/market/list-toolbar';
import { MarketStats, type MarketFigure } from '@/components/market/market-stats';
import { TeamLeadsLink } from '@/components/market/team-leads-link';
import { MobileFilters } from '@/components/tenders/mobile-filters';
import { withLocale } from '@/i18n/locale-path';
import { resolveLocale } from '@/i18n/params';
import { gated } from '@/lib/api/gated';
import { createServerApi, createViewerApi } from '@/lib/api/server';
import { formatNumber } from '@/lib/format/numbers';
import { awardsHref, parseAwardQuery, toAwardParams } from '@/lib/market/query';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<'/[locale]/awards'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAwards' });
  const query = parseAwardQuery(await searchParams);
  const filtered = Object.values(query).some((value) => value !== undefined && value !== 1);
  return pageMetadata({
    locale,
    path: routes.awards,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noIndex: filtered,
  });
}

/** The headline figures, read from the public award facets: visible before signing in. */
async function awardFigures(facets: TenderFacets | null, locale: Locale): Promise<MarketFigure[]> {
  if (facets === null) {
    return [];
  }
  const t = await getTranslations({ locale, namespace: 'webAwards.stats' });
  const consulting = facets.categories.find((bucket) => bucket.value === 'consulting');
  return [
    { id: 'notices', label: t('notices'), value: formatNumber(facets.total, locale) },
    {
      id: 'countries',
      label: t('countries'),
      value: formatNumber(facets.countries.filter((bucket) => bucket.count > 0).length, locale),
    },
    ...(consulting === undefined
      ? []
      : [
          {
            id: 'consulting',
            label: t('consulting'),
            value: formatNumber(consulting.count, locale),
          },
        ]),
  ];
}

export default async function AwardsPage({ params, searchParams }: PageProps<'/[locale]/awards'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webAwards');
  const common = await getTranslations('common');
  const query = parseAwardQuery(await searchParams);
  const { api } = await createViewerApi({ tags: ['awards'] });
  const publicApi = await createServerApi({ tags: ['awards'] });
  const [result, facets] = await Promise.all([
    gated(api.awards.list(toAwardParams(query))),
    settle('awards.countries', publicApi.tenders.facets({ stage: ['awarded'] })),
  ]);
  const figures = await awardFigures(facets, locale);
  const activeFilters = [query.country, query.category, query.subcategory, query.role].filter(
    (value) => value !== undefined,
  ).length;
  const filters = <AwardFilters query={query} facets={facets} />;
  return (
    <div className="bg-canvas flex-1">
      <Container className="flex flex-col gap-5 py-6 sm:py-8">
        <PageHeader
          title={t('title')}
          description={t('lead')}
          actions={<TeamLeadsLink />}
          className="pb-0"
        />
        <MarketStats label={t('stats.label')} figures={figures} />
        {result.ok ? (
          <>
            <ListSearch
              action={withLocale(routes.awards, locale)}
              label={t('searchLabel')}
              placeholder={t('searchPlaceholder')}
              submitLabel={t('searchSubmit')}
              value={query.q}
              keep={{
                country: query.country,
                category: query.category,
                subcategory: query.subcategory,
                role: query.role,
              }}
            />
            <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <FilterSidebar label={t('filters.title')}>
                <div className="lg:hidden">
                  <MobileFilters
                    title={t('filters.title')}
                    triggerLabel={t('filters.title')}
                    activeCount={activeFilters}
                  >
                    {filters}
                  </MobileFilters>
                </div>
                <div className="hidden lg:block">{filters}</div>
              </FilterSidebar>
              <section aria-labelledby="awards-results" className="flex min-w-0 flex-col gap-3">
                <ResultsBar
                  id="awards-results"
                  heading={t('resultsHeading')}
                  count={t('count', { count: result.data.total })}
                />
                <AwardFilterChips query={query} />
                {query.role !== undefined && query.q !== undefined ? (
                  <p className="text-muted-foreground text-xs">{t('filters.roleHint')}</p>
                ) : null}
                {result.data.items.length === 0 ? (
                  <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
                ) : (
                  <div className="@container">
                    <AwardColumns />
                    <ol className="border-heading flex flex-col border-t @3xl:border-t-0">
                      {result.data.items.map((award) => (
                        <li key={award.noticeId}>
                          <AwardRow award={award} />
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                <ListPagination
                  page={result.data.page}
                  totalPages={Math.min(
                    Math.ceil(result.data.total / result.data.pageSize),
                    MAX_PAGE,
                  )}
                  href={(page) => awardsHref({ ...query, page })}
                />
                {Math.ceil(result.data.total / result.data.pageSize) > MAX_PAGE ? (
                  <p className="text-muted-foreground text-center text-xs">
                    {common('pagination.depthCapped', { max: MAX_PAGE })}
                  </p>
                ) : null}
              </section>
            </div>
          </>
        ) : (
          <MembersOnly access={result.access} returnTo={withLocale(awardsHref(query), locale)} />
        )}
      </Container>
    </div>
  );
}
