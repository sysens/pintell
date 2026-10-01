'use client';

import { isApiRequestError } from '@pintell/api-client';
import { Button, EmptyState, KeyValueList, PageHeader, Skeleton } from '@pintell/ui';
import { accountTypeOf } from '@pintell/contracts';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { AccountTypeBadge } from '@/components/data/account-type-badge';
import { SectionCard } from '@/components/data/section-card';
import { OrganizationStatusBadge } from '@/components/data/status-badges';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

import { AllowanceCard } from './allowance-card';
import { DecisionCard } from './decision-card';
import { OrganizationHistory } from './organization-history';
import { MembersTable, UsageTable } from './organization-tables';
import { QuestionHistory } from './question-history';
import { VendorProfileCard } from './vendor-profile-card';

function BackLink() {
  const t = useTranslations('consoleOrganizations.detail');
  return (
    <Button asChild variant="link" size="sm" className="h-auto self-start px-0">
      <Link href="/organizations">
        <ArrowLeftIcon aria-hidden="true" />
        {t('back')}
      </Link>
    </Button>
  );
}

/**
 * One organization (L-51): the decision, the allowance with the months behind it, what the
 * organization declares about itself, and the questions behind those months, on one page,
 * because "is this limit right" needs them together.
 */
export function OrganizationDetailView({ id }: { id: string }) {
  const t = useTranslations('consoleOrganizations.detail');
  const tState = useTranslations('common.state');
  const tEnums = useTranslations('enums');
  const tValue = useTranslations('consoleLayout.value');
  const api = useApi();
  const format = useFormat();
  const countryLabel = useUpstreamLabel('country');
  const query = useQuery({
    queryKey: queryKeys.organizations.detail(id),
    queryFn: ({ signal }) => api.console.organizations.get(id, { signal }),
  });

  if (query.data === undefined) {
    if (query.isError) {
      const missing = isApiRequestError(query.error) && query.error.code === 'not_found';
      return (
        <div className="flex flex-col gap-4">
          <BackLink />
          {missing ? (
            <EmptyState title={tState('notFoundTitle')} />
          ) : (
            <QueryError error={query.error} onRetry={() => void query.refetch()} />
          )}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <BackLink />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const organization = query.data;
  const reviewer = organization.reviewedBy?.name ?? null;
  const reviewed =
    organization.reviewedAt === null
      ? t('notReviewed')
      : reviewer === null
        ? format.dateTime(organization.reviewedAt)
        : t('reviewedBy', { date: format.dateTime(organization.reviewedAt), name: reviewer });

  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      <PageHeader
        title={organization.name}
        meta={
          <>
            <OrganizationStatusBadge status={organization.status} />
            <AccountTypeBadge kind={organization.kind} />
            <span>{tEnums(`plan.${organization.plan}`)}</span>
            <span className="text-muted-foreground">
              {t('registered', { date: format.date(organization.createdAt) })}
            </span>
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-2">
          <DecisionCard organization={organization} />
          <AllowanceCard
            key={`${organization.plan}:${String(organization.tokenLimitOverride)}`}
            organization={organization}
            format={format}
          />
          <UsageTable usage={organization.usage} format={format} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard title={t('profile')}>
            <KeyValueList
              items={[
                {
                  id: 'accountType',
                  label: t('accountType'),
                  value: tEnums(`accountType.${accountTypeOf(organization.kind)}`),
                },
                { id: 'slug', label: t('slug'), value: organization.slug ?? tValue('empty') },
                {
                  id: 'kind',
                  label: t('kind'),
                  value:
                    organization.kind === null
                      ? tValue('empty')
                      : tEnums(`organizationKind.${organization.kind}`),
                },
                {
                  id: 'country',
                  label: t('country'),
                  value:
                    organization.country === null
                      ? tValue('empty')
                      : countryLabel(organization.country),
                },
                {
                  id: 'members',
                  label: t('members'),
                  value: format.number(organization.memberCount),
                },
                {
                  id: 'lastActive',
                  label: t('lastActive'),
                  value:
                    organization.lastActiveAt === null
                      ? t('neverActive')
                      : format.dateTime(organization.lastActiveAt),
                },
                { id: 'reviewed', label: t('reviewed'), value: reviewed },
                { id: 'note', label: t('reviewNote'), value: organization.reviewNote },
              ]}
            />
          </SectionCard>
          <OrganizationHistory organization={organization} format={format} />
          <MembersTable members={organization.members} format={format} />
        </div>
      </div>
      <VendorProfileCard
        organizationId={organization.id}
        accountType={accountTypeOf(organization.kind)}
        format={format}
      />
      <QuestionHistory organizationId={organization.id} format={format} />
    </div>
  );
}
