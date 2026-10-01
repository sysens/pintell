'use client';

import type { ConsoleRequirement, ReviewDecision } from '@pintell/contracts';
import {
  Button,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from '@pintell/ui';
import { CheckIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

import type { Formatters } from '@/lib/format/use-format';

import { NoticeCell } from '../shared/notice-cell';
import { ConfidenceValue } from '../shared/requirement-badges';
import { useKeyLabel } from '../shared/use-requirement-keys';

export interface QueueTableProps {
  rows: readonly ConsoleRequirement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDecide: (row: ConsoleRequirement, decision: ReviewDecision) => void;
  /** Decisions are blocked while the note of the selected row is invalid. */
  decisionsBlocked: boolean;
  format: Formatters;
}

/**
 * The queue page as a table. The selected row is marked `aria-current`, outlined, and kept
 * in view as the keyboard moves the selection; the view announces it separately.
 */
export function QueueTable({
  rows,
  selectedId,
  onSelect,
  onDecide,
  decisionsBlocked,
  format,
}: QueueTableProps) {
  const t = useTranslations('consoleReview.queue');
  const keyLabel = useKeyLabel();
  const rowElements = useRef(new Map<string, HTMLTableRowElement>());

  useEffect(() => {
    if (selectedId !== null) {
      rowElements.current.get(selectedId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedId]);

  return (
    <Table>
      <TableCaption className="sr-only">{t('caption')}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="text-right">{t('column.confidence')}</TableHead>
          <TableHead>{t('column.requirement')}</TableHead>
          <TableHead>{t('column.quote')}</TableHead>
          <TableHead>{t('column.notice')}</TableHead>
          <TableHead className="text-right">{t('column.actions')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const selected = row.id === selectedId;
          const label = keyLabel(row.key, row.labels);
          return (
            <TableRow
              key={row.id}
              ref={(element) => {
                if (element !== null) {
                  rowElements.current.set(row.id, element);
                }
                return () => {
                  rowElements.current.delete(row.id);
                };
              }}
              aria-current={selected ? 'true' : undefined}
              data-state={selected ? 'selected' : undefined}
              onClick={() => {
                onSelect(row.id);
              }}
              className={cn(
                'cursor-pointer align-top',
                selected && 'outline-ring bg-accent outline-2 -outline-offset-2',
              )}
            >
              <TableCell className="text-right">
                <ConfidenceValue value={row.confidence} format={format} />
              </TableCell>
              <TableCell>
                <div className="flex max-w-64 min-w-44 flex-col gap-0.5">
                  <span className="text-sm font-semibold">{label}</span>
                  <span className="text-muted-foreground font-mono text-xs break-all">
                    {row.key}
                  </span>
                  <span className="line-clamp-2 text-xs">{row.description}</span>
                </div>
              </TableCell>
              <TableCell>
                <p
                  translate="no"
                  className="line-clamp-3 max-w-md min-w-56 text-xs break-words whitespace-pre-wrap"
                >
                  {row.evidenceQuote}
                </p>
              </TableCell>
              <TableCell>
                <NoticeCell notice={row} format={format} />
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={t('approveRow', { key: label })}
                    title={t('approveRow', { key: label })}
                    disabled={decisionsBlocked && selected}
                    onClick={(event) => {
                      // The row is about to leave the list; selecting it would undo the move.
                      event.stopPropagation();
                      onDecide(row, 'approved');
                    }}
                  >
                    <CheckIcon aria-hidden="true" className="text-success-foreground" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={t('rejectRow', { key: label })}
                    title={t('rejectRow', { key: label })}
                    disabled={decisionsBlocked && selected}
                    onClick={(event) => {
                      event.stopPropagation();
                      onDecide(row, 'rejected');
                    }}
                  >
                    <XIcon aria-hidden="true" className="text-destructive" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
