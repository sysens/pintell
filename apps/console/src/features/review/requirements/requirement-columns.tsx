'use client';

import type { ConsoleRequirement } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import type { Formatters } from '@/lib/format/use-format';

import { EvidenceQuote } from '../shared/evidence-quote';
import { NoticeCell, PrivateUploadMarker, SourceLink } from '../shared/notice-cell';
import { ConfidenceValue, GroundingBadge, LayerValue } from '../shared/requirement-badges';
import { useKeyLabel } from '../shared/use-requirement-keys';
import { NarrowButton, RequirementKeyCell, ReviewCell } from './requirement-cells';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/**
 * Columns of the audit. The evidence quote is a column, not a detail view: auditing means
 * reading the requirement next to its quote, and a comparison that costs a click per row is
 * one nobody makes.
 */
export function useRequirementColumns({
  format,
  onNarrowNotice,
  onNarrowDocument,
}: {
  format: Formatters;
  onNarrowNotice: (noticeId: string) => void;
  onNarrowDocument: (documentId: string) => void;
}): ColumnDef<ConsoleRequirement>[] {
  const t = useTranslations('consoleReview.requirements');
  const tEnums = useTranslations('enums');
  const keyLabel = useKeyLabel();

  return useMemo(
    () => [
      {
        id: 'notice',
        header: t('column.notice'),
        cell: ({ row }) => (
          <NoticeCell
            notice={row.original}
            format={format}
            action={
              <NarrowButton
                label={t('onlyNotice', { id: row.original.noticeId })}
                onClick={() => {
                  onNarrowNotice(row.original.noticeId);
                }}
              />
            }
          />
        ),
      },
      {
        id: 'key',
        header: t('column.key'),
        cell: ({ row }) => (
          <RequirementKeyCell
            row={row.original}
            label={keyLabel(row.original.key, row.original.labels)}
          />
        ),
      },
      {
        id: 'requirement',
        header: t('column.requirement'),
        cell: ({ row }) => (
          <p className="max-w-64 min-w-44 text-sm break-words">{row.original.description}</p>
        ),
      },
      {
        id: 'quote',
        header: t('column.quote'),
        cell: ({ row }) => <EvidenceQuote quote={row.original.evidenceQuote} />,
      },
      {
        id: 'grounding',
        header: t('column.grounding'),
        cell: ({ row }) => <GroundingBadge grounding={row.original.grounding} />,
      },
      {
        id: 'importance',
        header: t('column.importance'),
        cell: ({ row }) => (
          <span className="block min-w-24 text-sm">
            {tEnums(`importance.${row.original.importance}`)}
          </span>
        ),
      },
      {
        id: 'layer',
        header: t('column.layer'),
        cell: ({ row }) => <LayerValue layer={row.original.layer} />,
      },
      {
        id: 'confidence',
        header: t('column.confidence'),
        meta: NUMERIC,
        cell: ({ row }) => <ConfidenceValue value={row.original.confidence} format={format} />,
      },
      {
        id: 'review',
        header: t('column.review'),
        cell: ({ row }) => <ReviewCell row={row.original} format={format} />,
      },
      {
        id: 'source',
        header: t('column.source'),
        cell: ({ row }) => {
          const documentId = row.original.sourceDocumentId;
          return (
            <div className="flex flex-col items-start gap-1.5">
              <SourceLink
                row={row.original}
                action={
                  documentId === null ? null : (
                    <NarrowButton
                      label={t('onlyDocument')}
                      onClick={() => {
                        onNarrowDocument(documentId);
                      }}
                    />
                  )
                }
              />
              <PrivateUploadMarker organizationId={row.original.ownerOrganizationId} />
            </div>
          );
        },
      },
    ],
    [t, tEnums, keyLabel, format, onNarrowNotice, onNarrowDocument],
  );
}
