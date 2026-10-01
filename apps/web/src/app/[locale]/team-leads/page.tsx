import { MAX_PAGE } from '@pintell/contracts';
import { EmptyState, PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ListPagination } from '@/components/common/list-pagination';
import { MembersOnly } from '@/components/common/members-only';
import { Container } from '@/components/layout/container';
import { ListSearch } from '@/components/market/list-search';
import { ResultsBar } from '@/components/market/list-toolbar';
import { TeamLeadsTable } from '@/components/market/team-leads-table';
import { withLocale } from '@/i18n/locale-path';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { gated } from '@/lib/api/gated';
import { createViewerApi } from '@/lib/api/server';
import { parseTeamLeadQuery, teamLeadsHref, toTeamLeadParams } from '@/lib/market/query';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/team-leads'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webCompanies.leads' });
  return pageMetadata({
    locale,
    path: routes.teamLeads,
    title: t('metaTitle'),
    description: t('metaDescription'),
    noIndex: true,
  });
}

/**
 * Legacy `GET /api/team-leads/`: the World Bank staff behind the mirrored
 * projects, searchable by name. Members only, like every contact the product holds.
 */
export default async function TeamLeadsPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webCompanies.leads');
  const query = parseTeamLeadQuery(await searchParams);
  const { api } = await createViewerApi({ tags: ['team-leads'] });
  const result = await gated(api.teamLeads.list(toTeamLeadParams(query)));
  return (
    <div className="bg-canvas flex-1">
      <Container className="flex flex-col gap-5 py-6 sm:py-8">
        <PageHeader title={t('title')} description={t('lead')} className="pb-0" />
        {result.ok ? (
          <>
            <ListSearch
              action={withLocale(routes.teamLeads, locale)}
              label={t('searchLabel')}
              placeholder={t('searchPlaceholder')}
              submitLabel={t('apply')}
              value={query.q}
            />
            <section aria-labelledby="team-leads-results" className="flex flex-col gap-3">
              <ResultsBar
                id="team-leads-results"
                heading={t('caption')}
                count={t('count', { count: result.data.total })}
                controls={
                  query.q === undefined ? null : (
                    <Link
                      href={routes.teamLeads}
                      className="text-foreground text-xs font-semibold underline-offset-2 hover:underline"
                    >
                      {t('reset')}
                    </Link>
                  )
                }
              />
              {result.data.items.length === 0 ? (
                <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
              ) : (
                <TeamLeadsTable leads={result.data.items} />
              )}
              <ListPagination
                page={result.data.page}
                totalPages={Math.min(Math.ceil(result.data.total / result.data.pageSize), MAX_PAGE)}
                href={(page) => teamLeadsHref({ ...query, page })}
              />
            </section>
          </>
        ) : (
          <MembersOnly access={result.access} returnTo={withLocale(teamLeadsHref(query), locale)} />
        )}
      </Container>
    </div>
  );
}
