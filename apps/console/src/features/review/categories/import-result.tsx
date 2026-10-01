'use client';

import type { CategoryImportResult } from '@pintell/contracts';
import {
  StatTile,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import type { Formatters } from '@/lib/format/use-format';

/**
 * What the API did with an import. `lines` maps each sent row (the API reports 0-based
 * indexes into `rows`) back to the line of the file the operator knows.
 */
export function ImportResult({
  result,
  lines,
  format,
}: {
  result: CategoryImportResult;
  lines: readonly number[];
  format: Formatters;
}) {
  const t = useTranslations('consoleReview.categories.result');
  const tValue = useTranslations('consoleLayout.value');
  const tiles = [
    { id: 'received', value: result.received },
    { id: 'updated', value: result.updated },
    { id: 'unchanged', value: result.unchanged },
    { id: 'notFound', value: result.notFound },
    { id: 'duplicates', value: result.duplicates },
  ] as const;

  return (
    <section aria-label={t('title')} className="flex flex-col gap-3">
      <h3 className="text-heading text-sm font-bold">{t('title')}</h3>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map((tile) => (
          <StatTile key={tile.id} label={t(tile.id)} value={format.number(tile.value)} />
        ))}
      </div>
      {result.errors.length === 0 ? null : (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-sm font-semibold">{t('errors')}</h4>
          <p className="text-muted-foreground text-xs">{t('errorsNote')}</p>
          <div className="max-h-72 overflow-auto rounded-md border">
            <Table>
              <TableCaption className="sr-only">{t('caption')}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">{t('column.line')}</TableHead>
                  <TableHead>{t('column.noticeId')}</TableHead>
                  <TableHead>{t('column.reason')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.errors.map((error) => (
                  <TableRow key={`${String(error.row)}:${error.noticeId}`}>
                    <TableCell className="text-right tabular-nums">
                      {lines[error.row] ?? tValue('empty')}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{error.noticeId}</TableCell>
                    <TableCell className="text-sm">{t(`code.${error.code}`)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </section>
  );
}
