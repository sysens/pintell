import type { Locale } from '@pintell/i18n';
import { Badge, PageHeader } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { Container } from '@/components/layout/container';

import { AccountCard, StatusBadge } from './account-card';
import { MembersCard, NotificationsCard, SavedSearchesCard } from './activity-cards';
import { CompletenessCard } from './completeness-card';
import type { DashboardData } from './dashboard-data';
import { RecommendationsCard } from './recommendations-card';

/**
 * The member's dashboard ("Kabinet"), one layout per account type. A company
 * sees its organization: name, review status, plan, profile completeness,
 * members, recommended tenders, saved searches and notifications. An expert
 * sees themselves: their name and status, their expert profile's completeness
 * and assignments for individual consultants, with the same searches and
 * notifications, and no members (the account is theirs alone).
 */
export function DashboardView({
  data,
  locale,
  timeZone,
}: {
  data: DashboardData;
  locale: Locale;
  timeZone: string;
}) {
  const t = useTranslations('webDashboard');
  const enums = useTranslations('enums');
  const { accountType, organization } = data;
  const title =
    accountType === 'expert' ? (data.personName ?? organization.name) : organization.name;
  return (
    <div className="bg-canvas flex-1">
      <Container className="flex flex-col gap-6 py-6 sm:py-8">
        <PageHeader
          eyebrow={t('eyebrow')}
          title={title}
          description={t(`${accountType}.lead`)}
          meta={
            <>
              <StatusBadge status={organization.status} />
              <Badge variant="outline" size="lg" radius="full" className="text-foreground">
                {enums(`accountType.${accountType}`)}
              </Badge>
            </>
          }
          className="pb-0"
        />
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-5">
            <CompletenessCard
              accountType={accountType}
              profile={data.profile}
              locale={locale}
              timeZone={timeZone}
            />
            <RecommendationsCard
              accountType={accountType}
              items={data.recommendations}
              locale={locale}
            />
          </div>
          <aside className="flex min-w-0 flex-col gap-5">
            <AccountCard
              accountType={accountType}
              organization={organization}
              locale={locale}
              timeZone={timeZone}
            />
            {accountType === 'company' ? <MembersCard count={data.memberCount} /> : null}
            <SavedSearchesCard searches={data.savedSearches} />
            <NotificationsCard unread={data.unreadNotifications} />
          </aside>
        </div>
      </Container>
    </div>
  );
}
