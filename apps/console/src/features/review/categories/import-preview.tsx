'use client';

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { ToneBadge, type Tone } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';

import type { ImportPreviewRow, ImportProblem, ImportRowStatus } from './category-csv';

/** Rendering thousands of rows helps nobody; the problems come first, so they are all seen. */
const SHOWN_ROWS = 200;

const STATUS_TONE: Readonly<Record<ImportRowStatus, Tone>> = {
  valid: 'success',
  invalid: 'danger',
  duplicate: 'warning',
};

const STATUS_ORDER: Readonly<Record<ImportRowStatus, number>> = {
  invalid: 0,
  duplicate: 1,
  valid: 2,
};

function useProblemText(): (problem: ImportProblem) => string {
  const t = useTranslations('consoleReview.categories.import.problem');
  return (problem) => {
    switch (problem.code) {
      case 'missingNoticeId':
        return t('missingNoticeId');
      case 'invalidNoticeId':
        return t('invalidNoticeId');
      case 'invalidCategory':
        return t('invalidCategory', { value: problem.value });
      case 'invalidSubcategory':
        return t('invalidSubcategory', { value: problem.value });
      case 'subcategoryNotConsulting':
        return t('subcategoryNotConsulting');
      case 'duplicate':
        return t('duplicate', { line: String(problem.line) });
    }
  };
}

/** The checked rows of a file: counts, then each row with its status and problems. */
export function ImportPreviewTable({
  rows,
  valid,
  invalid,
  duplicates,
  format,
}: {
  rows: readonly ImportPreviewRow[];
  valid: number;
  invalid: number;
  duplicates: number;
  format: Formatters;
}) {
  const t = useTranslations('consoleReview.categories.import');
  const tValue = useTranslations('consoleLayout.value');
  const problemText = useProblemText();
  const shown = [...rows]
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.line - b.line)
    .slice(0, SHOWN_ROWS);

  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="text-sm font-semibold">
        {t('summary', {
          total: rows.length,
          valid: format.number(valid),
          invalid: format.number(invalid),
          duplicates: format.number(duplicates),
        })}
      </p>
      {shown.length < rows.length ? (
        <p className="text-muted-foreground text-xs">
          {t('shown', { shown: format.number(shown.length), total: format.number(rows.length) })}
        </p>
      ) : null}
      <div className="max-h-96 overflow-auto rounded-md border">
        <Table>
          <TableCaption className="sr-only">{t('caption')}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="text-right">{t('column.line')}</TableHead>
              <TableHead>{t('column.noticeId')}</TableHead>
              <TableHead>{t('column.category')}</TableHead>
              <TableHead>{t('column.subcategory')}</TableHead>
              <TableHead>{t('column.check')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row) => (
              <TableRow key={row.line} className="align-top">
                <TableCell className="text-right tabular-nums">{row.line}</TableCell>
                <TableCell className="font-mono text-xs break-all">
                  {row.noticeId === '' ? tValue('empty') : row.noticeId}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.category === '' ? tValue('empty') : row.category}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.subcategory ?? tValue('empty')}
                </TableCell>
                <TableCell>
                  <div className="flex max-w-80 flex-col items-start gap-1">
                    <ToneBadge tone={STATUS_TONE[row.status]}>
                      {t(`status.${row.status}`)}
                    </ToneBadge>
                    {row.problems.map((problem) => (
                      <span key={problem.code} className="text-xs">
                        {problemText(problem)}
                      </span>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
