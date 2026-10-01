'use client';

import type { ConsoleRequirement } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { NoticeLink } from '@/features/content-shared/content-links';
import { GroundingBadge, ReviewStatusBadge } from '@/features/content-shared/status-badges';
import type { Formatters } from '@/lib/format/use-format';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/** Columns of the requirements read from one document (explorer level 4). */
export function useRequirementColumns(format: Formatters): ColumnDef<ConsoleRequirement>[] {
  const t = useTranslations('consolePipeline.explorer.requirements');
  const tEnums = useTranslations('enums');
  const tValue = useTranslations('consoleLayout.value');
  const locale = useLocale();
  return useMemo(
    (): ColumnDef<ConsoleRequirement>[] => [
      {
        id: 'requirement',
        header: t('requirement'),
        cell: ({ row }) => (
          <div className="flex max-w-72 min-w-48 flex-col gap-0.5">
            <span className="font-semibold">{row.original.labels[locale]}</span>
            <span className="text-muted-foreground font-mono text-[0.6875rem] break-all">
              {row.original.key}
            </span>
            <span className="text-muted-foreground text-xs">
              {tEnums(`requirementGroup.${row.original.group}`)}
              {row.original.isMandatory ? ` · ${t('mandatory')}` : ''}
            </span>
          </div>
        ),
      },
      {
        id: 'expression',
        header: t('expression'),
        cell: ({ row }) => (
          <div className="flex max-w-80 min-w-56 flex-col gap-0.5">
            <span className="text-sm">{row.original.description}</span>
            <span className="text-muted-foreground text-xs">
              {tEnums(`appliesTo.${row.original.appliesTo}`)}
            </span>
          </div>
        ),
      },
      {
        id: 'notice',
        header: t('notice'),
        cell: ({ row }) => <NoticeLink noticeId={row.original.noticeId} />,
      },
      {
        id: 'layer',
        header: t('layer'),
        cell: ({ row }) => (
          <span
            className="font-mono text-xs font-semibold"
            title={tEnums(`extractionLayer.${row.original.layer}`)}
          >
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
        id: 'importance',
        header: t('importance'),
        cell: ({ row }) => (
          <span className="text-xs">{tEnums(`importance.${row.original.importance}`)}</span>
        ),
      },
      {
        id: 'review',
        header: t('review'),
        cell: ({ row }) => <ReviewStatusBadge status={row.original.reviewStatus} />,
      },
      {
        id: 'confidence',
        header: t('confidence'),
        meta: NUMERIC,
        cell: ({ row }) =>
          tValue('percent', { value: format.number(Math.round(row.original.confidence * 100)) }),
      },
      {
        id: 'evidence',
        header: t('evidence'),
        cell: ({ row }) =>
          row.original.evidenceQuote.trim() === '' ? (
            <span className="text-muted-foreground text-xs">{t('noQuote')}</span>
          ) : (
            <blockquote className="border-border max-h-32 max-w-md min-w-56 overflow-y-auto border-l-2 pl-2 text-xs whitespace-pre-line italic">
              {row.original.evidenceQuote}
            </blockquote>
          ),
      },
    ],
    [t, tEnums, tValue, locale, format],
  );
}
