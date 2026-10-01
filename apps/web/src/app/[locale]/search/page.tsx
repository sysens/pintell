import { PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { SearchApp } from '@/components/search/search-app';
import { parseSearchFilters } from '@/components/search/search-filters';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { parseSearchState } from '@/lib/search/params';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/search'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webSearch.meta' });
  return pageMetadata({
    locale,
    path: routes.search,
    title: t('title'),
    description: t('description'),
    noIndex: true,
  });
}

/** Legacy L-60: meaning-and-keyword search with results readable in the citation dock. */
export default async function SearchPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  await requireMember(routes.search, locale);
  const query = await searchParams;
  const state = parseSearchState(query);
  const filters = parseSearchFilters(query, state);
  const t = await getTranslations({ locale, namespace: 'webSearch.meta' });
  return (
    <ClientMessages locale={locale} namespaces={['webSearch', 'webChat', 'enums']}>
      <div className="bg-canvas flex flex-1 flex-col">
        <Container className="pt-6 sm:pt-8">
          <PageHeader title={t('title')} description={t('lead')} className="pb-0" />
        </Container>
        <SearchApp state={state} filters={filters} />
      </div>
    </ClientMessages>
  );
}
