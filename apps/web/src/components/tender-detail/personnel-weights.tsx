import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { formatQuantity } from '@/lib/format/numbers';
import type { PersonnelWeightTable } from '@/lib/tenders/evaluation-view';

/**
 * How each expert's CV is scored within the personnel part: one row per
 * aspect, a column per origin (international, national). An aspect a column
 * does not score reads "—": the bank weighs it for the other origin only.
 */
export function PersonnelWeights({ table }: { table: PersonnelWeightTable }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.evaluation');
  const enums = useTranslations('enums');
  const cell = (value: number | undefined) =>
    value === undefined ? '—' : t('weightValue', { weight: formatQuantity(value, locale) });
  return (
    <section aria-labelledby="personnel-weights" className="flex flex-col gap-2">
      <h3 id="personnel-weights" className="text-heading text-sm font-semibold">
        {t('personnel')}
      </h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('aspect')}</TableHead>
            {table.origins.map((origin) => (
              <TableHead key={origin} className="text-right">
                {enums(`expertOrigin.${origin}`)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row) => (
            <TableRow key={row.aspect}>
              <TableCell className="whitespace-normal">
                {enums(`personnelAspect.${row.aspect}`)}
              </TableCell>
              {table.origins.map((origin) => (
                <TableCell key={origin} className="text-right tabular-nums">
                  {cell(row.weights[origin])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
