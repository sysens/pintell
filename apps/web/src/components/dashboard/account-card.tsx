import type { AccountType, ActiveOrganization, OrganizationStatus } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Badge, KeyValueList, type BadgeVariant } from '@pintell/ui';
import { ShieldCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { formatInstant } from '@/lib/format/dates';

/** Confirmation is a real status, so it takes the status tones; the word is always on the badge. */
const STATUS_TONE: Readonly<Record<OrganizationStatus, BadgeVariant>> = {
  confirmed: 'success-light',
  pending: 'warning-light',
  rejected: 'destructive-light',
};

/** The review status as a badge, worded, never told by colour alone. */
export function StatusBadge({ status }: { status: OrganizationStatus }) {
  const enums = useTranslations('enums');
  return (
    <Badge variant={STATUS_TONE[status]} size="lg" radius="full">
      {enums(`organizationStatus.${status}`)}
    </Badge>
  );
}

/** The account's facts: its type, review status, plan, the viewer's role and when it registered. */
export function AccountCard({
  accountType,
  organization,
  locale,
  timeZone,
}: {
  accountType: AccountType;
  organization: ActiveOrganization;
  locale: Locale;
  timeZone: string;
}) {
  const t = useTranslations('webDashboard.account');
  const enums = useTranslations('enums');
  return (
    <DetailSection title={t('title')} icon={<ShieldCheckIcon aria-hidden="true" />}>
      <KeyValueList
        items={[
          { id: 'type', label: t('type'), value: enums(`accountType.${accountType}`) },
          {
            id: 'status',
            label: t('status'),
            value: enums(`organizationStatus.${organization.status}`),
          },
          { id: 'plan', label: t('plan'), value: enums(`plan.${organization.plan}`) },
          ...(accountType === 'company'
            ? [
                {
                  id: 'role',
                  label: t('role'),
                  value: enums(`organizationRole.${organization.role}`),
                },
              ]
            : []),
          {
            id: 'since',
            label: t('since'),
            value: formatInstant(organization.createdAt, locale, timeZone).date,
          },
        ]}
      />
    </DetailSection>
  );
}
