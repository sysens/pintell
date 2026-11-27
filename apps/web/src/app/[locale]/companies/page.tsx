import { MAX_PAGE } from '@pintell/contracts';
import { EmptyState, PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ListPagination } from '@/components/common/list-pagination';
import { MembersOnly } from '@/components/common/members-only';
import { Container } from '@/components/layout/container';
import { CompaniesTable } from '@/components/market/companies-table';
import {
  CompanyFilterChips,
  CompanyFilters,
  CompanySort,
} from '@/components/market/company-filters';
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
import { companiesHref, parseCompanyQuery, toCompanyParams } from '@/lib/market/query';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<'/[locale]/companies'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webCompanies.roster' });
  const query = parseCompanyQuery(await searchParams);
  const filtered =
    query.q !== undefined ||
    query.country !== undefined ||
    query.category !== undefined ||
    query.page > 1;
  return pageMetadata({
    locale,
    path: routes.companies,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noIndex: filtered || query.sort !== 'wins',
  });
}

export default async function CompaniesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/companies'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webCompanies');
  const query = parseCompanyQuery(await searchParams);
  const { api } = await createViewerApi({ tags: ['companies'] });
  const publicApi = await createServerApi({ tags: ['companies'] });
  const [result, facets] = await Promise.all([
    gated(api.companies.list(toCompanyParams(query))),
    settle('companies.countries', publicApi.tenders.facets({ stage: ['awarded'] })),
  ]);
  const number = (value: number): string => formatNumber(value, locale);
  const figures: MarketFigure[] = [
    ...(result.ok
      ? [{ id: 'companies', label: t('stats.companies'), value: number(result.data.total) }]
      : []),
    ...(facets === null
      ? []
      : [
          { id: 'notices', label: t('stats.notices'), value: number(facets.total) },
          {
            id: 'countries',
            label: t('stats.countries'),
            value: number(facets.countries.filter((bucket) => bucket.count > 0).length),
          },
        ]),
  ];
  const activeFilters = [query.country, query.category].filter(
    (value) => value !== undefined,
  ).length;
  const filters = <CompanyFilters query={query} facets={facets} />;
  return (
    <div className="bg-canvas flex-1">
      <Container className="flex flex-col gap-5 py-6 sm:py-8">
        <PageHeader
          title={t('roster.title')}
          description={t('roster.lead')}
          actions={<TeamLeadsLink />}
          className="pb-0"
        />
        <MarketStats label={t('stats.label')} figures={figures} />
        {result.ok ? (
          <>
            <ListSearch
              action={withLocale(routes.companies, locale)}
              label={t('roster.searchLabel')}
              placeholder={t('roster.searchPlaceholder')}
              submitLabel={t('roster.searchSubmit')}
              value={query.q}
              keep={{
                country: query.country,
                category: query.category,
                sort: query.sort === 'wins' ? undefined : query.sort,
              }}
            />
            <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <FilterSidebar label={t('roster.filters')}>
                <div className="lg:hidden">
                  <MobileFilters
                    title={t('roster.filters')}
                    triggerLabel={t('roster.filters')}
                    activeCount={activeFilters}
                  >
                    {filters}
                  </MobileFilters>
                </div>
                <div className="hidden lg:block">{filters}</div>
              </FilterSidebar>
              <section aria-labelledby="companies-results" className="flex min-w-0 flex-col gap-3">
                <ResultsBar
                  id="companies-results"
                  heading={t('roster.caption')}
                  count={t('roster.count', { count: result.data.total })}
                  controls={<CompanySort query={query} />}
                />
                <CompanyFilterChips query={query} />
                {result.data.items.length === 0 ? (
                  <EmptyState title={t('roster.emptyTitle')} description={t('roster.emptyBody')} />
                ) : (
                  <CompaniesTable companies={result.data.items} query={query} />
                )}
                <p className="text-muted-foreground text-xs">
                  {t('roster.usdCaveat', { example: t('roster.covers', { usd: '3', wins: '5' }) })}
                </p>
                <ListPagination
                  page={result.data.page}
                  totalPages={Math.min(
                    Math.ceil(result.data.total / result.data.pageSize),
                    MAX_PAGE,
                  )}
                  href={(page) => companiesHref({ ...query, page })}
                />
              </section>
            </div>
          </>
        ) : (
          <MembersOnly access={result.access} returnTo={withLocale(companiesHref(query), locale)} />
        )}
      </Container>
    </div>
  );
}
