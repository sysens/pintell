import { Button, PageHeader } from '@pintell/ui';
import { BellRingIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { NotificationList } from '@/components/alerts/notification-list';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/notifications'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAlerts.notifications' });
  return pageMetadata({
    locale,
    path: routes.notifications,
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/** Legacy L-63: in-app notifications, newest first. */
export default async function NotificationsPage({ params }: Props) {
  const locale = await resolveLocale(params);
  await requireMember(routes.notifications, locale);
  const t = await getTranslations({ locale, namespace: 'webAlerts.notifications' });
  return (
    <ClientMessages locale={locale} namespaces={['webAlerts', 'enums']}>
      <div className="bg-canvas flex-1">
        <Container className="flex max-w-4xl flex-col gap-5 py-6 sm:py-8">
          <PageHeader
            title={t('title')}
            description={t('lead')}
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href={routes.savedSearches}>
                  <BellRingIcon aria-hidden="true" />
                  {t('manage')}
                </Link>
              </Button>
            }
            className="pb-0"
          />
          <NotificationList />
        </Container>
      </div>
    </ClientMessages>
  );
}
