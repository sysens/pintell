import { EXPERT_DIRECTORY_SORTS, MAX_PAGE } from '@pintell/contracts';
import { EmptyState, PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ListPagination } from '@/components/common/list-pagination';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { ExpertCard } from '@/components/experts/expert-card';
import { ExpertFilterChips } from '@/components/experts/expert-filter-chips';
import { ExpertFilters } from '@/components/experts/expert-filters';
import { ExpertSort } from '@/components/experts/expert-sort';
import { FacetPanel } from '@/components/market/facet-links';
import { FilterSidebar } from '@/components/market/filter-sidebar';
import { ResultsBar } from '@/components/market/list-toolbar';
import { MobileFilters } from '@/components/tenders/mobile-filters';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import {
  expertsHref,
  hasExpertFilters,
  parseExpertQuery,
  toListParams,
} from '@/lib/experts/filters';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/experts'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webExperts.directory' });
  return pageMetadata({
    locale,
    path: routes.experts,
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/** Legacy L-55: the faceted expert directory; every filter lives in the URL. */
export default async function ExpertsPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  const { api } = await requireMember(routes.experts, locale);
  const query = parseExpertQuery(await searchParams);
  const result = await api.experts.list(toListParams(query));
  const t = await getTranslations({ locale, namespace: 'webExperts.directory' });
  const search = await getTranslations({ locale, namespace: 'webExperts.search' });
  const totalPages = Math.min(Math.max(1, Math.ceil(result.total / result.pageSize)), MAX_PAGE);
  const active = hasExpertFilters(query);
  const filters = (
    <FacetPanel
      title={t('filters')}
      clear={active ? { label: t('clear'), href: routes.experts } : null}
    >
      <ExpertFilters query={query} />
    </FacetPanel>
  );
  return (
    <ClientMessages locale={locale} namespaces={['webExperts', 'enums']}>
      <div className="bg-canvas flex-1">
        <Container className="flex flex-col gap-5 py-6 sm:py-8">
          <PageHeader
            title={t('title')}
            description={t('lead')}
            className="pb-0"
            actions={
              <Link
                href={routes.expertSearches}
                className="text-foreground text-sm font-semibold underline-offset-2 hover:underline"
              >
                {search('entry')}
              </Link>
            }
          />
          <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <FilterSidebar label={t('filters')}>
              <div className="lg:hidden">
                <MobileFilters
                  title={t('filters')}
                  triggerLabel={t('filters')}
                  activeCount={active ? 1 : 0}
                >
                  {filters}
                </MobileFilters>
              </div>
              <div className="hidden lg:block">{filters}</div>
            </FilterSidebar>
            <section aria-labelledby="experts-results" className="flex min-w-0 flex-col gap-3">
              <ResultsBar
                id="experts-results"
                heading={t('results')}
                count={t(result.totalIsEstimate ? 'countEstimate' : 'count', {
                  count: result.total,
                  formatted: formatNumber(result.total, locale),
                })}
                controls={<ExpertSort query={query} sorts={EXPERT_DIRECTORY_SORTS} />}
                live
              />
              <ExpertFilterChips query={query} />
              {result.items.length === 0 ? (
                <EmptyState
                  title={t('emptyTitle')}
                  description={t('emptyBody')}
                  action={
                    active ? (
                      <Link
                        href={routes.experts}
                        className="text-foreground text-sm font-semibold underline-offset-2 hover:underline"
                      >
                        {t('clear')}
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                <ul className="border-heading flex flex-col border-t">
                  {result.items.map((expert) => (
                    <li key={expert.id}>
                      <ExpertCard expert={expert} query={query} />
                    </li>
                  ))}
                </ul>
              )}
              {totalPages > 1 ? (
                <ListPagination
                  page={result.page}
                  totalPages={totalPages}
                  href={(page) => expertsHref({ ...query, page })}
                />
              ) : null}
            </section>
          </div>
        </Container>
      </div>
    </ClientMessages>
  );
}
