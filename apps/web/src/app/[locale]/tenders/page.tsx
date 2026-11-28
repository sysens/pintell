import { Show } from '@clerk/nextjs';
import { MAX_PAGE } from '@pintell/contracts';
import { PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SaveSearchButton } from '@/components/alerts/save-search-button';
import { Container } from '@/components/layout/container';
import { FilterSidebar } from '@/components/market/filter-sidebar';
import { ClientMessages } from '@/components/member/client-messages';
import { AdvancedFilters } from '@/components/tenders/advanced-filters';
import { advancedFilterOptions } from '@/components/tenders/advanced-options';
import { FeedModeSwitch } from '@/components/tenders/feed-mode-switch';
import { FocusFlags } from '@/components/tenders/focus-flags';
import { ArchiveProgress, ListStats } from '@/components/tenders/list-stats';
import { TenderListNavigationProvider } from '@/components/tenders/list-navigation';
import { TenderFacetsPanel } from '@/components/tenders/tender-facets';
import { TenderFilterChips } from '@/components/tenders/tender-filter-chips';
import { TenderResults } from '@/components/tenders/tender-results';
import { TenderSearch } from '@/components/tenders/tender-search';
import { withLocale } from '@/i18n/locale-path';
import { redirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { createServerApi } from '@/lib/api/server';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';
import {
  EMPTY_TENDER_QUERY,
  hasActiveFilters,
  parseTenderQuery,
  tendersHref,
  toFacetParams,
  toListParams,
} from '@/lib/tenders/filters';
import { advancedFilterLabels, focusCountries } from '@/lib/tenders/list-labels';
import { listModeHref, listModeOf } from '@/lib/tenders/list-modes';

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<'/[locale]/tenders'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webTenders' });
  const { query } = parseTenderQuery(await searchParams);
  const mode = listModeOf(query);
  const named = mode === 'forecasting' || mode === 'job_board';
  // Filtered, archived and paged variants are not separate documents for search
  // engines; the feed and each named view are.
  const noIndex =
    hasActiveFilters(query) || mode === 'archive' || query.page > 1 || query.sort !== undefined;
  return pageMetadata({
    locale,
    path: named ? listModeHref(EMPTY_TENDER_QUERY, mode) : routes.tenders,
    title: t(`modes.${mode}.metaTitle`),
    description: t(`modes.${mode}.metaDescription`),
    noIndex,
  });
}

/**
 * Legacy L-57. The default view is the actionable feed — open opportunities
 * in the focus region, with a strip of its countries — and `?focus=false`
 * opens the whole archive; each has its own headline figures. `?view=`
 * opens a named list: forecasting (announced and expected work) or the job
 * board (open calls for individual consultants).
 */
export default async function TendersPage({
  params,
  searchParams,
}: PageProps<'/[locale]/tenders'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webTenders');
  const { query, pageCapped, ignored } = parseTenderQuery(await searchParams);
  const api = await createServerApi({ tags: ['tenders'] });
  // The list is the page: when it fails the error boundary takes over. Facets
  // and figures are extras and degrade to a note.
  const [result, facets, stats] = await Promise.all([
    api.tenders.list(toListParams(query)),
    settle('tenders.facets', api.tenders.facets(toFacetParams(query))),
    settle('tenders.stats', api.tenders.stats()),
  ]);
  // A page past the end (a bookmarked page 3 after the list shrank, a typed
  // page 999) opens the last page that exists instead of an empty one.
  const lastPage = Math.max(1, Math.min(MAX_PAGE, Math.ceil(result.total / result.pageSize)));
  if (result.items.length === 0 && query.page > lastPage) {
    return redirect({ href: tendersHref({ ...query, page: lastPage }), locale });
  }
  const [advancedLabels, flags] = await Promise.all([
    advancedFilterLabels(locale),
    query.focus ? focusCountries(facets, locale) : Promise.resolve([]),
  ]);
  const mode = listModeOf(query);
  // The headline figures describe the feed and the archive; a named view has its own lead instead.
  const figures = mode === 'focus' || mode === 'archive' ? stats : null;
  return (
    <TenderListNavigationProvider query={query}>
      <div className="bg-canvas flex-1">
        <section className="bg-background border-b">
          <Container className="flex flex-col gap-5 py-6 lg:py-8">
            <PageHeader
              title={t(`modes.${mode}.title`)}
              description={t(`modes.${mode}.lead`)}
              actions={
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <FeedModeSwitch query={query} />
                  <Show when="signed-in" treatPendingAsSignedOut={false}>
                    <ClientMessages locale={locale} namespaces={['webAlerts', 'enums']}>
                      <SaveSearchButton
                        filters={toFacetParams(query)}
                        suggestedName={query.q ?? t('list.title')}
                      />
                    </ClientMessages>
                  </Show>
                </div>
              }
              className="pb-0"
            />
            {figures === null ? null : (
              <ListStats stats={figures} focus={query.focus} locale={locale} />
            )}
            {figures === null ? null : (
              <ArchiveProgress archive={figures.archive} locale={locale} />
            )}
          </Container>
        </section>
        <Container className="flex flex-col gap-4 py-6">
          <div className="flex flex-col gap-3">
            <TenderSearch
              action={withLocale(routes.tenders, locale)}
              labels={{
                label: t('list.searchLabel'),
                placeholder: t('list.searchPlaceholder'),
                submit: t('list.searchSubmit'),
              }}
            />
            {flags.length === 0 ? null : (
              <FocusFlags label={t('feed.flagsLabel')} countries={flags} />
            )}
            <AdvancedFilters
              labels={advancedLabels}
              options={advancedFilterOptions(facets, query, locale)}
            />
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
            <FilterSidebar label={t('facets.title')} className="hidden lg:block">
              <TenderFacetsPanel facets={facets} query={query} locale={locale} variant="sidebar" />
            </FilterSidebar>
            <section aria-label={t('list.resultsHeading')} className="min-w-0">
              <TenderResults
                result={result}
                query={query}
                pageCapped={pageCapped}
                ignored={ignored}
                locale={locale}
                chips={<TenderFilterChips query={query} facets={facets} locale={locale} />}
                filters={
                  <TenderFacetsPanel
                    facets={facets}
                    query={query}
                    locale={locale}
                    variant="sheet"
                  />
                }
              />
            </section>
          </div>
        </Container>
      </div>
    </TenderListNavigationProvider>
  );
}
