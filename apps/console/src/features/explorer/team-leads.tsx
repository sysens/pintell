'use client';

import type { ConsoleTeamLead, EmailSource } from '@pintell/contracts';
import { DataTable, EmptyState } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { type Tone, ToneBadge } from '@/components/data/tone-badge';
import { ExternalLink } from '@/features/content-shared/content-links';
import type { Formatters } from '@/lib/format/use-format';

/** A derived address is a guess until someone sees it published. */
const EMAIL_SOURCE_TONE: Readonly<Record<EmailSource, Tone>> = {
  verified: 'success',
  pattern: 'warning',
};

function useTeamLeadColumns(format: Formatters): ColumnDef<ConsoleTeamLead>[] {
  const t = useTranslations('consoleLayout.content.teamLeads');
  const tSource = useTranslations('enums.emailSource');
  const tValue = useTranslations('consoleLayout.value');
  return useMemo(
    (): ColumnDef<ConsoleTeamLead>[] => [
      {
        id: 'name',
        header: t('name'),
        cell: ({ row }) => (
          <div className="flex min-w-40 flex-col gap-0.5">
            <span className="font-semibold">{row.original.name}</span>
            <span className="text-muted-foreground font-mono text-xs">{row.original.slug}</span>
          </div>
        ),
      },
      {
        id: 'position',
        header: t('position'),
        cell: ({ row }) => {
          const parts = [row.original.title, row.original.unit].filter(
            (part): part is string => part !== null,
          );
          return parts.length === 0 ? tValue('empty') : parts.join(', ');
        },
      },
      {
        id: 'dutyStation',
        header: t('dutyStation'),
        cell: ({ row }) => row.original.dutyStation ?? tValue('empty'),
      },
      {
        id: 'email',
        header: t('email'),
        cell: ({ row }) => {
          const { email, emailSource, emailConfidence } = row.original;
          if (email === null) {
            return <span className="text-muted-foreground text-xs">{t('noEmail')}</span>;
          }
          return (
            <div className="flex max-w-80 flex-col items-start gap-1">
              <span className="font-mono text-xs break-all">{email}</span>
              {emailSource === null ? null : (
                <ToneBadge tone={EMAIL_SOURCE_TONE[emailSource]}>{tSource(emailSource)}</ToneBadge>
              )}
              {emailConfidence === null ? null : (
                <span className="text-muted-foreground text-xs">
                  {t('confidence', {
                    value: tValue('percent', {
                      value: format.number(Math.round(emailConfidence * 100)),
                    }),
                  })}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'refreshed',
        header: t('refreshed'),
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5 text-xs whitespace-nowrap">
            <span>
              {row.original.enrichedAt === null
                ? t('never')
                : format.dateTime(row.original.enrichedAt)}
            </span>
            {row.original.bankPageCheckedAt === null ? null : (
              <span className="text-muted-foreground">
                {t('bankPageChecked', { time: format.dateTime(row.original.bankPageCheckedAt) })}
              </span>
            )}
          </div>
        ),
      },
      {
        id: 'links',
        header: t('links'),
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5 text-xs">
            {row.original.bankPageUrl === null ? null : (
              <ExternalLink href={row.original.bankPageUrl}>{t('bankPage')}</ExternalLink>
            )}
            {row.original.profileUrl === null ? null : (
              <ExternalLink href={row.original.profileUrl}>{t('profile')}</ExternalLink>
            )}
          </div>
        ),
      },
    ],
    [t, tSource, tValue, format],
  );
}

/**
 * The project's World Bank team leads (legacy admin TeamLeadProfile): whether each work
 * address was seen published or only follows the staff pattern, and when it was refreshed.
 */
export function TeamLeadsCard({ leads, format }: { leads: ConsoleTeamLead[]; format: Formatters }) {
  const t = useTranslations('consoleLayout.content.teamLeads');
  const columns = useTeamLeadColumns(format);
  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      <DataTable
        caption={t('caption')}
        columns={columns}
        data={leads}
        getRowId={(row) => row.slug}
        className="rounded-none border-0 shadow-none"
        emptyState={<EmptyState title={t('empty')} className="border-0" />}
      />
    </SectionCard>
  );
}
