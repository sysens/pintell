import { accountTypeOf } from '@pintell/contracts';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { DASHBOARD_RECOMMENDATIONS } from '@/components/dashboard/dashboard-data';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { redirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { requireMember } from '@/lib/auth/require-member';
import { memberCount } from '@/lib/dashboard/members';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/dashboard'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webDashboard.meta' });
  return pageMetadata({
    locale,
    path: routes.dashboard,
    title: t('title'),
    description: t('description'),
    noIndex: true,
  });
}

/**
 * The member's dashboard ("Kabinet"), where a confirmed sign-in lands: the
 * company's or the expert's own summary, read from the endpoints the full
 * pages use. Each part that fails is reported and shown as unavailable; the
 * rest of the page still renders.
 */
export default async function DashboardPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { me, api } = await requireMember(routes.dashboard, locale);
  const organization = me.organization;
  if (organization === null) {
    return redirect({ href: routes.onboarding, locale });
  }
  const accountType = accountTypeOf(organization.kind);
  const [profile, recommendations, savedSearches, notifications, members] = await Promise.all([
    settle('dashboard.profile', api.organization.profile()),
    settle(
      'dashboard.recommendations',
      api.compliance.recommendations({
        page: 1,
        pageSize: DASHBOARD_RECOMMENDATIONS,
        ...(accountType === 'expert' ? { audience: 'individual' } : {}),
      }),
    ),
    settle('dashboard.savedSearches', api.savedSearches.list()),
    settle('dashboard.notifications', api.notifications.list({ limit: 1, unreadOnly: true })),
    accountType === 'company'
      ? settle('dashboard.members', memberCount(organization.id))
      : Promise.resolve(null),
  ]);
  return (
    <DashboardView
      locale={locale}
      timeZone={DEFAULT_TIME_ZONE}
      data={{
        accountType,
        organization,
        personName: me.user.fullName,
        profile,
        recommendations: recommendations?.items ?? null,
        savedSearches: savedSearches?.items ?? null,
        unreadNotifications: notifications?.unreadCount ?? null,
        memberCount: members,
      }}
    />
  );
}
