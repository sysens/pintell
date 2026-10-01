'use client';

import type { ConsoleAwardBidder, ConsoleNoticeAward } from '@pintell/contracts';
import { DataTable, EmptyState, KeyValueList } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ExternalLink } from '@/features/content-shared/content-links';
import type { Formatters } from '@/lib/format/use-format';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/** An amount with the currency exactly as the notice printed it (an ISO code or a name). */
function useAmount(format: Formatters) {
  const t = useTranslations('consoleLayout.content.award');
  return useCallback(
    (amount: number | null, currency: string | null): string | null => {
      if (amount === null) {
        return null;
      }
      const value = format.number(amount);
      return currency === null ? value : t('amount', { amount: value, currency });
    },
    [t, format],
  );
}

/** The winner's website with where it was found; nothing when a lookup found none. */
function SupplierWebsite({ award, format }: { award: ConsoleNoticeAward; format: Formatters }) {
  const t = useTranslations('consoleLayout.content.award');
  if (award.supplierWebsite === null) {
    return award.supplierWebsiteCheckedAt === null ? t('notLookedUp') : null;
  }
  return (
    <div className="flex flex-col gap-0.5">
      <ExternalLink href={award.supplierWebsite}>{award.supplierWebsite}</ExternalLink>
      {award.supplierWebsiteSource === null || award.supplierWebsiteCheckedAt === null ? null : (
        <span className="text-muted-foreground text-xs">
          {t('websiteFound', {
            source: award.supplierWebsiteSource,
            time: format.dateTime(award.supplierWebsiteCheckedAt),
          })}
        </span>
      )}
    </div>
  );
}

function useBidderColumns(format: Formatters): ColumnDef<ConsoleAwardBidder>[] {
  const t = useTranslations('consoleLayout.content.award');
  const tRole = useTranslations('enums.bidderRole');
  const tValue = useTranslations('consoleLayout.value');
  const amount = useAmount(format);
  return useMemo(
    (): ColumnDef<ConsoleAwardBidder>[] => [
      {
        id: 'role',
        header: t('role'),
        cell: ({ row }) => <span className="text-xs">{tRole(row.original.role)}</span>,
      },
      {
        id: 'bidder',
        header: t('bidder'),
        cell: ({ row }) => (
          <div className="flex max-w-96 min-w-48 flex-col gap-0.5">
            <span className="font-semibold">{row.original.name}</span>
            {row.original.reference === null ? null : (
              <span className="text-muted-foreground font-mono text-xs">
                {t('reference', { reference: row.original.reference })}
              </span>
            )}
            {row.original.jvMembers.length === 0 ? null : (
              <span className="text-muted-foreground text-xs">
                {t('jointVenture', { members: row.original.jvMembers.join(', ') })}
              </span>
            )}
            {row.original.address === null ? null : (
              <span className="text-muted-foreground text-xs">{row.original.address}</span>
            )}
          </div>
        ),
      },
      {
        id: 'country',
        header: t('country'),
        cell: ({ row }) => row.original.country ?? tValue('empty'),
      },
      {
        id: 'price',
        header: t('price'),
        meta: NUMERIC,
        cell: ({ row }) => amount(row.original.price, row.original.currency) ?? tValue('empty'),
      },
      {
        id: 'reason',
        header: t('reason'),
        cell: ({ row }) =>
          row.original.rejectionReason === null ? null : (
            <span className="block max-w-md min-w-40 text-xs">{row.original.rejectionReason}</span>
          ),
      },
    ],
    [t, tRole, tValue, amount],
  );
}

/**
 * The award parsed from a contract award notice (legacy admin ContractAward): the prices,
 * the winner and every bidder by role, as the notice printed them.
 */
export function AwardCard({ award, format }: { award: ConsoleNoticeAward; format: Formatters }) {
  const t = useTranslations('consoleLayout.content.award');
  const amount = useAmount(format);
  const columns = useBidderColumns(format);
  const lookedUp = award.supplierWebsite !== null || award.supplierWebsiteCheckedAt !== null;
  return (
    <div className="flex flex-col gap-4">
      <SectionCard title={t('title')} description={t('description')}>
        <KeyValueList
          items={[
            {
              id: 'date',
              label: t('awardDate'),
              value: award.awardDate === null ? null : format.calendarDate(award.awardDate),
            },
            { id: 'duration', label: t('duration'), value: award.contractDuration },
            {
              id: 'contract',
              label: t('contractPrice'),
              value: amount(award.contractPrice, award.currency),
            },
            {
              id: 'evaluated',
              label: t('evaluatedPrice'),
              value: amount(award.evaluatedPrice, award.currency),
            },
            {
              id: 'opening',
              label: t('bidOpeningPrice'),
              value: amount(award.bidOpeningPrice, award.currency),
            },
            {
              id: 'supplier',
              label: t('supplier'),
              value: award.isAnonymous ? t('anonymous') : award.supplierName,
            },
            { id: 'country', label: t('supplierCountry'), value: award.supplierCountry },
            {
              id: 'website',
              label: t('website'),
              // A lookup that found nothing leaves the row out; one never run says so.
              value:
                award.isAnonymous || (lookedUp && award.supplierWebsite === null) ? null : (
                  <SupplierWebsite award={award} format={format} />
                ),
            },
            {
              id: 'parsed',
              label: t('parsed'),
              value: t('parsedValue', {
                time: format.dateTime(award.parsedAt),
                version: format.number(award.parserVersion),
              }),
            },
          ]}
        />
      </SectionCard>
      <SectionCard
        title={t('biddersTitle', { count: award.bidders.length })}
        description={t('biddersDescription')}
        flush
      >
        <DataTable
          caption={t('biddersCaption')}
          columns={columns}
          data={award.bidders}
          getRowId={(row) => `${row.role}:${String(row.position)}`}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('noBidders')} className="border-0" />}
        />
      </SectionCard>
    </div>
  );
}
