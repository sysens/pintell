'use client';

import type { ConsoleExpertPosition } from '@pintell/contracts';
import { DataTable, EmptyState } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ModuleLink } from '@/features/content-shared/content-links';
import { explorerDocumentHref, organizationHref } from '@/features/content-shared/links';
import { GroundingBadge } from '@/features/content-shared/status-badges';
import type { Formatters } from '@/lib/format/use-format';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

function usePositionColumns(
  context: { noticeId: string; projectId: string | undefined },
  format: Formatters,
): ColumnDef<ConsoleExpertPosition>[] {
  const t = useTranslations('consoleLayout.content.positions');
  const tRuns = useTranslations('consoleLayout.content.runs');
  const tLayer = useTranslations('enums.extractionLayer');
  const locale = useLocale();
  const { noticeId, projectId } = context;
  return useMemo(
    (): ColumnDef<ConsoleExpertPosition>[] => [
      {
        id: 'position',
        header: t('position'),
        cell: ({ row }) => (
          <div className="flex max-w-80 min-w-48 flex-col gap-0.5">
            <span className="font-semibold">{row.original.title}</span>
            <span className="text-muted-foreground text-xs">
              {row.original.role === null ? t('unfiled') : row.original.role.names[locale]}
            </span>
          </div>
        ),
      },
      {
        id: 'count',
        header: t('count'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.count),
      },
      {
        id: 'mandatory',
        header: t('mandatory'),
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.isMandatory ? t('mandatory') : t('optional')}
          </span>
        ),
      },
      {
        id: 'layer',
        header: t('layer'),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold" title={tLayer(row.original.layer)}>
            {row.original.layer}
          </span>
        ),
      },
      {
        id: 'grounding',
        header: t('grounding'),
        cell: ({ row }) => <GroundingBadge grounding={row.original.grounding} />,
      },
      {
        id: 'evidence',
        header: t('evidence'),
        cell: ({ row }) => (
          <blockquote className="border-border max-h-32 max-w-md min-w-56 overflow-y-auto border-l-2 pl-2 text-xs whitespace-pre-line italic">
            {row.original.evidenceQuote}
          </blockquote>
        ),
      },
      {
        id: 'source',
        header: t('source'),
        cell: ({ row }) => {
          const { sourceDocumentId, ownerOrganizationId } = row.original;
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              {sourceDocumentId === null ? (
                <span>{tRuns('noticeText')}</span>
              ) : (
                <ModuleLink
                  module="explorer"
                  href={explorerDocumentHref(sourceDocumentId, { noticeId, projectId })}
                >
                  {tRuns('document')}
                </ModuleLink>
              )}
              {ownerOrganizationId === null ? null : (
                <ModuleLink module="organizations" href={organizationHref(ownerOrganizationId)}>
                  {tRuns('privateUpload')}
                </ModuleLink>
              )}
            </div>
          );
        },
      },
    ],
    [t, tRuns, tLayer, locale, noticeId, projectId, format],
  );
}

/**
 * The expert positions read from one notice (legacy admin TenderExpertPosition), each with
 * the quote it rests on. Read-only: a position belongs to the run that wrote it.
 */
export function ExpertPositionsCard({
  positions,
  noticeId,
  projectId,
  format,
}: {
  positions: ConsoleExpertPosition[];
  noticeId: string;
  projectId: string | undefined;
  format: Formatters;
}) {
  const t = useTranslations('consoleLayout.content.positions');
  const columns = usePositionColumns({ noticeId, projectId }, format);
  return (
    <SectionCard
      title={t('title', { count: positions.length })}
      description={t('description')}
      flush
    >
      <DataTable
        caption={t('caption')}
        columns={columns}
        data={positions}
        getRowId={(row) => row.id}
        className="rounded-none border-0 shadow-none"
        emptyState={<EmptyState title={t('empty')} className="border-0" />}
      />
    </SectionCard>
  );
}
