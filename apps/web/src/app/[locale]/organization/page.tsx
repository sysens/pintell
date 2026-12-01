import { OrganizationProfile } from '@clerk/nextjs';
import { accountTypeOf } from '@pintell/contracts';
import { Badge, KeyValueList, PageHeader, type BadgeVariant } from '@pintell/ui';
import { ShieldCheckIcon, UsersIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { DetailSection } from '@/components/market/detail-section';
import { UsageCard } from '@/components/organization/usage-card';
import { redirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { requireMember } from '@/lib/auth/require-member';
import { formatInstant } from '@/lib/format/dates';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/organization'>;

/** Confirmation is a real status, so it takes the status tones; the word is always on the badge. */
const STATUS_TONE: Readonly<Record<'confirmed' | 'pending' | 'rejected', BadgeVariant>> = {
  confirmed: 'success-light',
  pending: 'warning-light',
  rejected: 'destructive-light',
};

/*
 * Clerk's screen inside the page's frame: its own card chrome is removed so
 * the frame draws the border, and its sidebar sits on the muted band like the
 * frame headers. Colours come from the global token appearance.
 */
const PROFILE_APPEARANCE = {
  elements: {
    rootBox: 'w-full',
    cardBox: 'w-full max-w-none rounded-none border-0 shadow-none',
    navbar: 'border-r border-border bg-muted/40',
    scrollBox: 'rounded-none',
  },
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webOrganization' });
  return pageMetadata({
    locale,
    path: routes.organization,
    title: t('title'),
    description: t('lead'),
    noIndex: true,
  });
}

/**
 * Legacy L-63: the organization — members, invitations and roles through
 * Clerk's own screen (hash routing, so no catch-all route), with the product
 * facts beside it: confirmation status, plan and this period's allowance.
 * Companies only: an expert account is one person, with no members to manage
 * and no invitations to send, so it is sent to its dashboard.
 */
export default async function OrganizationPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { me, api } = await requireMember(routes.organization, locale);
  if (accountTypeOf(me.organization?.kind ?? null) === 'expert') {
    return redirect({ href: routes.dashboard, locale });
  }
  const usage = await settle('organization.usage', api.organization.usage());
  const t = await getTranslations({ locale, namespace: 'webOrganization' });
  const enums = await getTranslations({ locale, namespace: 'enums' });
  const organization = me.organization;
  return (
    <div className="bg-canvas flex-1">
      <Container className="flex flex-col gap-6 py-6 sm:py-8">
        <PageHeader
          eyebrow={t('eyebrow')}
          title={organization?.name ?? t('title')}
          description={t('lead')}
          meta={
            organization === null ? undefined : (
              <>
                <Badge variant={STATUS_TONE[organization.status]} size="lg" radius="full">
                  {enums(`organizationStatus.${organization.status}`)}
                </Badge>
                <Badge variant="outline" size="lg" radius="full" className="text-foreground">
                  {t('planBadge', { plan: enums(`plan.${organization.plan}`) })}
                </Badge>
                <span className="text-muted-foreground">
                  {t('roleLine', { role: enums(`organizationRole.${organization.role}`) })}
                </span>
              </>
            )
          }
          className="pb-0"
        />
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <DetailSection
            title={t('members')}
            description={t('membersLead')}
            icon={<UsersIcon aria-hidden="true" />}
            flush
          >
            <div className="min-w-0 overflow-x-auto">
              <OrganizationProfile routing="hash" appearance={PROFILE_APPEARANCE} />
            </div>
          </DetailSection>
          <aside className="flex flex-col gap-5 lg:sticky lg:top-20">
            {organization === null ? null : (
              <DetailSection
                title={t('status.title')}
                icon={<ShieldCheckIcon aria-hidden="true" />}
              >
                <KeyValueList
                  items={[
                    {
                      id: 'status',
                      label: t('status.status'),
                      value: enums(`organizationStatus.${organization.status}`),
                    },
                    {
                      id: 'plan',
                      label: t('status.plan'),
                      value: enums(`plan.${organization.plan}`),
                    },
                    {
                      id: 'role',
                      label: t('status.role'),
                      value: enums(`organizationRole.${organization.role}`),
                    },
                    {
                      id: 'kind',
                      label: t('status.kind'),
                      value:
                        organization.kind === null
                          ? t('status.kindUnknown')
                          : enums(`organizationKind.${organization.kind}`),
                    },
                    {
                      id: 'since',
                      label: t('status.since'),
                      value: formatInstant(organization.createdAt, locale, DEFAULT_TIME_ZONE).date,
                    },
                  ]}
                />
              </DetailSection>
            )}
            <UsageCard usage={usage} locale={locale} timeZone={DEFAULT_TIME_ZONE} />
          </aside>
        </div>
      </Container>
    </div>
  );
}
