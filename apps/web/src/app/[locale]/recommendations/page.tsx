import { type ConsultingAudience, consultingAudienceSchema, MAX_PAGE } from '@pintell/contracts';
import { Button, EmptyState, PageHeader } from '@pintell/ui';
import { UserRoundPenIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';

import { ListPagination } from '@/components/common/list-pagination';
import { Container } from '@/components/layout/container';
import { ResultsBar, SegmentedLinks } from '@/components/market/list-toolbar';
import { ClientMessages } from '@/components/member/client-messages';
import { RecommendationRow } from '@/components/recommendations/recommendation-row';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/recommendations'>;

/** Score floors offered as quick filters. */
const FLOORS = [0, 40, 60, 80] as const;

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

function href(page: number, minScore: number, audience: ConsultingAudience | undefined): string {
  const query = new URLSearchParams();
  if (audience !== undefined) {
    query.set('audience', audience);
  }
  if (minScore > 0) {
    query.set('minScore', String(minScore));
  }
  if (page > 1) {
    query.set('page', String(page));
  }
  const search = query.toString();
  return search === '' ? routes.recommendations : `${routes.recommendations}?${search}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webRecommendations' });
  return pageMetadata({
    locale,
    path: routes.recommendations,
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/** Legacy L-63: open tenders ranked by how well they match the organization's profile. */
export default async function RecommendationsPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  const { api } = await requireMember(routes.recommendations, locale);
  const raw = await searchParams;
  const page = Math.min(
    z.coerce
      .number()
      .int()
      .min(1)
      .catch(1)
      .parse(first(raw.page) ?? 1),
    MAX_PAGE,
  );
  const floor = z.coerce
    .number()
    .int()
    .catch(0)
    .parse(first(raw.minScore) ?? 0);
  const minScore = FLOORS.find((value) => value === floor) ?? 0;
  // `individual`: an expert's assignments for individual consultants (the dashboard's link).
  const parsedAudience = consultingAudienceSchema.safeParse(first(raw.audience));
  const audience = parsedAudience.success ? parsedAudience.data : undefined;
  const result = await api.compliance.recommendations({
    page,
    pageSize: 20,
    ...(minScore > 0 ? { minScore } : {}),
    ...(audience === undefined ? {} : { audience }),
  });
  const t = await getTranslations({ locale, namespace: 'webRecommendations' });
  const totalPages = Math.min(Math.max(1, Math.ceil(result.total / result.pageSize)), MAX_PAGE);
  return (
    <ClientMessages locale={locale} namespaces={['webRecommendations', 'webCompliance', 'enums']}>
      <div className="bg-canvas flex-1">
        <Container className="flex flex-col gap-5 py-6 sm:py-8">
          <PageHeader
            title={t('title')}
            description={t('lead')}
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href={routes.profile}>
                  <UserRoundPenIcon aria-hidden="true" />
                  {t('improve')}
                </Link>
              </Button>
            }
            className="pb-0"
          />
          <section aria-labelledby="recommendations-results" className="flex flex-col gap-4">
            <ResultsBar
              id="recommendations-results"
              heading={t('title')}
              count={t('count', { count: result.total })}
              controls={
                <SegmentedLinks
                  label={t('floorLabel')}
                  options={FLOORS.map((value) => ({
                    key: String(value),
                    label: value === 0 ? t('floorAny') : t('floor', { score: value }),
                    href: href(1, value, audience),
                    active: value === minScore,
                  }))}
                />
              }
            />
            {result.items.length === 0 ? (
              <EmptyState
                title={t('emptyTitle')}
                description={t('emptyBody')}
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href={routes.profile}>{t('improve')}</Link>
                  </Button>
                }
              />
            ) : (
              <ol className="border-heading flex flex-col border-t">
                {result.items.map((item) => (
                  <RecommendationRow key={item.id} item={item} />
                ))}
              </ol>
            )}
            {totalPages > 1 ? (
              <ListPagination
                page={result.page}
                totalPages={totalPages}
                href={(target) => href(target, minScore, audience)}
              />
            ) : null}
          </section>
        </Container>
      </div>
    </ClientMessages>
  );
}
