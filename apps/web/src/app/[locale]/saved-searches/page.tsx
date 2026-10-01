import { PageHeader } from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SavedSearchList } from '@/components/alerts/saved-search-list';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/saved-searches'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAlerts.saved' });
  return pageMetadata({
    locale,
    path: routes.savedSearches,
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/** Legacy L-63: saved tender searches and how often each announces new matches. */
export default async function SavedSearchesPage({ params }: Props) {
  const locale = await resolveLocale(params);
  await requireMember(routes.savedSearches, locale);
  const t = await getTranslations({ locale, namespace: 'webAlerts.saved' });
  return (
    <ClientMessages locale={locale} namespaces={['webAlerts', 'enums']}>
      <div className="bg-canvas flex-1">
        <Container className="flex max-w-4xl flex-col gap-5 py-6 sm:py-8">
          <PageHeader title={t('title')} description={t('lead')} className="pb-0" />
          <SavedSearchList />
        </Container>
      </div>
    </ClientMessages>
  );
}
