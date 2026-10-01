'use client';

import type { ConsoleDocument } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import type { Formatters } from '@/lib/format/use-format';

import {
  DocumentActionsCell,
  DocumentContentCell,
  DocumentFetchCell,
  DocumentFileCell,
  DocumentNoticesCell,
  DocumentOriginCell,
  DocumentRequirementsCell,
  DocumentStateCell,
} from './document-cells';
import type { ContentFormatters } from './format';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

export interface DocumentColumnOptions {
  /** `full` for the document list; `compact` under a notice, where origin and notices are known. */
  variant: 'full' | 'compact';
  /** Where a document's name leads (its explorer page), or null for plain text. Keep it stable. */
  documentHref: (document: ConsoleDocument) => string | null;
}

/** Columns of a document table, shared by the document list and the explorer. */
export function useDocumentColumns(
  format: Formatters,
  content: ContentFormatters,
  { variant, documentHref }: DocumentColumnOptions,
): ColumnDef<ConsoleDocument>[] {
  const t = useTranslations('consolePipeline.shared.document');
  const tKind = useTranslations('enums.documentKind');

  return useMemo(() => {
    const columns: (ColumnDef<ConsoleDocument> | null)[] = [
      {
        id: 'file',
        header: t('file'),
        cell: ({ row }) => (
          <DocumentFileCell document={row.original} href={documentHref(row.original)} />
        ),
      },
      {
        id: 'kind',
        header: t('kind'),
        cell: ({ row }) => <span className="text-xs">{tKind(row.original.kind)}</span>,
      },
      {
        id: 'state',
        header: t('state'),
        cell: ({ row }) => <DocumentStateCell document={row.original} />,
      },
      variant === 'full'
        ? {
            id: 'origin',
            header: t('origin'),
            cell: ({ row }) => <DocumentOriginCell document={row.original} />,
          }
        : null,
      {
        id: 'content',
        header: t('content'),
        cell: ({ row }) => <DocumentContentCell document={row.original} content={content} />,
      },
      {
        id: 'fetch',
        header: t('fetch'),
        cell: ({ row }) => <DocumentFetchCell document={row.original} format={format} />,
      },
      variant === 'full'
        ? {
            id: 'notices',
            header: t('notices'),
            cell: ({ row }) => <DocumentNoticesCell document={row.original} />,
          }
        : null,
      {
        id: 'requirements',
        header: t('requirements'),
        meta: NUMERIC,
        cell: ({ row }) => <DocumentRequirementsCell document={row.original} format={format} />,
      },
      {
        id: 'actions',
        header: t('actions'),
        cell: ({ row }) => <DocumentActionsCell document={row.original} />,
      },
    ];
    return columns.filter((column) => column !== null);
  }, [t, tKind, format, content, variant, documentHref]);
}
