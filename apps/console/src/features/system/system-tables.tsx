'use client';

import type { ConfigEntry, ConsoleSystem } from '@pintell/contracts';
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

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

/** Live worker processes per queue; a queue nobody consumes is called out. */
export function WorkersTable({
  workers,
  format,
}: {
  workers: ConsoleSystem['workers'];
  format: Formatters;
}) {
  const t = useTranslations('consoleSystem.system.workers');
  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      {workers.length === 0 ? (
        <p className="text-destructive p-4 text-sm font-semibold">{t('empty')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t('caption')}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('queue')}</TableHead>
              <TableHead className="text-right">{t('count')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {workers.map((row) => (
              <TableRow key={row.queue}>
                <TableCell className="font-mono text-sm">{row.queue}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.workers === 0 ? (
                    <span className="text-destructive font-semibold">{t('none')}</span>
                  ) : (
                    format.number(row.workers)
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}

function ConfigValue({ value, format }: { value: ConfigEntry['value']; format: Formatters }) {
  const t = useTranslations('consoleSystem.system.config');
  if (value === null) {
    return <span className="text-muted-foreground">{t('unset')}</span>;
  }
  if (typeof value === 'boolean') {
    return <span className="font-semibold">{value ? t('on') : t('off')}</span>;
  }
  if (typeof value === 'number') {
    return <span className="tabular-nums">{format.number(value)}</span>;
  }
  return <code className="text-xs break-all">{value}</code>;
}

/** Non-secret settings the API reports, sorted as it sends them. */
export function ConfigTable({
  config,
  format,
}: {
  config: readonly ConfigEntry[];
  format: Formatters;
}) {
  const t = useTranslations('consoleSystem.system.config');
  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      {config.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">{t('empty')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t('caption')}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('key')}</TableHead>
              <TableHead>{t('value')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {config.map((entry) => (
              <TableRow key={entry.key}>
                <TableCell className="font-mono text-xs">{entry.key}</TableCell>
                <TableCell>
                  <ConfigValue value={entry.value} format={format} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}
