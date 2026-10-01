'use client';

import type { ConsoleOrganization } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { AccountTypeBadge } from '@/components/data/account-type-badge';
import { OrganizationStatusBadge } from '@/components/data/status-badges';
import { ToneBadge } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

import { DecisionButtons } from './decision-card';

const NUMERIC = { align: 'end' } as const;

/** Columns of the organization list; the name links to the detail page. */
export function useOrganizationColumns(format: Formatters): ColumnDef<ConsoleOrganization>[] {
  const t = useTranslations('consoleOrganizations.list');
  const tEnums = useTranslations('enums');
  const tValue = useTranslations('consoleLayout.value');
  const countryLabel = useUpstreamLabel('country');

  return useMemo(
    () => [
      {
        id: 'name',
        header: t('name'),
        cell: ({ row }) => (
          <div className="flex min-w-48 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <Link
                href={`/organizations/${encodeURIComponent(row.original.id)}`}
                className="text-foreground font-semibold underline-offset-4 hover:underline"
              >
                {row.original.name}
              </Link>
              <AccountTypeBadge kind={row.original.kind} />
            </span>
            <span className="text-muted-foreground text-xs">
              {[
                row.original.slug,
                row.original.kind === null ? null : tEnums(`organizationKind.${row.original.kind}`),
                row.original.country === null ? null : countryLabel(row.original.country),
              ]
                .filter((part) => part !== null)
                .join(' · ')}
            </span>
          </div>
        ),
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => <OrganizationStatusBadge status={row.original.status} />,
      },
      {
        id: 'plan',
        header: t('plan'),
        cell: ({ row }) => tEnums(`plan.${row.original.plan}`),
      },
      {
        id: 'members',
        header: t('members'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.memberCount),
      },
      {
        id: 'usage',
        header: t('usage'),
        meta: NUMERIC,
        cell: ({ row }) => {
          const { usedTokens, effectiveLimit, tokenLimitOverride } = row.original;
          return (
            <div className="flex flex-col items-end gap-1">
              <span>
                {t('usageOf', {
                  used: format.number(usedTokens),
                  limit:
                    effectiveLimit === null ? tValue('unlimited') : format.number(effectiveLimit),
                })}
              </span>
              {tokenLimitOverride === null ? null : (
                <ToneBadge tone="info">{t('ownLimit')}</ToneBadge>
              )}
            </div>
          );
        },
      },
      {
        id: 'registered',
        header: t('registered'),
        cell: ({ row }) => (
          <time dateTime={row.original.createdAt} className="whitespace-nowrap">
            {format.date(row.original.createdAt)}
          </time>
        ),
      },
      {
        id: 'lastActive',
        header: t('lastActive'),
        cell: ({ row }) =>
          row.original.lastActiveAt === null ? (
            <span className="text-muted-foreground">{t('neverActive')}</span>
          ) : (
            <time dateTime={row.original.lastActiveAt} className="whitespace-nowrap">
              {format.dateTime(row.original.lastActiveAt)}
            </time>
          ),
      },
      {
        id: 'reviewedBy',
        header: t('reviewedBy'),
        cell: ({ row }) => {
          const { reviewedAt, reviewedBy } = row.original;
          if (reviewedAt === null) {
            return <span className="text-muted-foreground">{t('notReviewed')}</span>;
          }
          return (
            <div className="flex flex-col">
              <span>{reviewedBy?.name ?? t('unknownReviewer')}</span>
              <time dateTime={reviewedAt} className="text-muted-foreground text-xs">
                {format.dateTime(reviewedAt)}
              </time>
            </div>
          );
        },
      },
      {
        id: 'decision',
        header: t('decision'),
        cell: ({ row }) => <DecisionButtons organization={row.original} />,
      },
    ],
    [t, tEnums, tValue, countryLabel, format],
  );
}
