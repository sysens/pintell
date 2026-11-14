import { PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SearchList } from '@/components/experts/search/search-list';
import { SearchUploadCard } from '@/components/experts/search/search-upload-card';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/experts/searches'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webExperts.search' });
  return pageMetadata({
    locale,
    path: routes.expertSearches,
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/**
 * The organization's expert searches: upload a tender document it holds (an
 * REOI, a Request for Proposals, Terms of Reference) and open the positions
 * read from each with the directory experts who fit them.
 */
export default async function ExpertSearchesPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { api } = await requireMember(routes.expertSearches, locale);
  const { items } = await api.organization.expertSearches.list();
  const t = await getTranslations({ locale, namespace: 'webExperts.search' });
  return (
    <ClientMessages locale={locale} namespaces={['webExperts']}>
      <div className="bg-canvas flex-1">
        <Container className="flex flex-col gap-5 py-6 sm:py-8">
          <PageHeader title={t('title')} description={t('lead')} className="pb-0" />
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <SearchUploadCard title={t('upload.title')} />
            <section aria-labelledby="expert-searches" className="flex min-w-0 flex-col gap-3">
              <h2 id="expert-searches" className="text-heading text-base font-bold">
                {t('list.title')}
              </h2>
              <SearchList searches={items} />
            </section>
          </div>
        </Container>
      </div>
    </ClientMessages>
  );
}
