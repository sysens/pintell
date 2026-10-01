'use client';

import type { IndexStatusReport } from '@pintell/contracts';
import {
  KeyValueList,
  Progress,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ToneBadge } from '@/components/data/tone-badge';
import type { ContentFormatters } from '@/features/content-shared/format';
import type { Formatters } from '@/lib/format/use-format';

/** What the index is built with; a new model or pipeline version re-indexes everything. */
export function IndexConfigCard({
  report,
  format,
}: {
  report: IndexStatusReport;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex.config');
  return (
    <SectionCard title={t('title')} description={t('description')}>
      <KeyValueList
        items={[
          {
            id: 'enabled',
            label: t('embeddings'),
            value: (
              <ToneBadge tone={report.enabled ? 'success' : 'warning'}>
                {report.enabled ? t('on') : t('off')}
              </ToneBadge>
            ),
          },
          {
            id: 'model',
            label: t('model'),
            value: <span className="font-mono text-xs break-all">{report.embedModel}</span>,
          },
          { id: 'dimensions', label: t('dimensions'), value: format.number(report.dimensions) },
          {
            id: 'pipeline',
            label: t('pipeline'),
            value: t('pipelineValue', { version: report.pipelineVersion }),
          },
          {
            id: 'checked',
            label: t('checkedAt'),
            value: <time dateTime={report.checkedAt}>{format.dateTime(report.checkedAt)}</time>,
          },
        ]}
      />
    </SectionCard>
  );
}

function CoverageRow({
  label,
  indexed,
  total,
  format,
  content,
}: {
  label: string;
  indexed: number;
  total: number;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex.archive');
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="text-muted-foreground text-xs tabular-nums">
          {t('indexedOf', { indexed: format.number(indexed), total: format.number(total) })}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <Progress
          value={total === 0 ? 0 : (indexed / total) * 100}
          aria-label={t('progressLabel', { label })}
          className="flex-1"
        />
        <span className="w-14 text-right text-sm font-semibold tabular-nums">
          {content.percent(indexed, total)}
        </span>
      </div>
    </div>
  );
}

/** How much of the stored archive can be found by meaning. */
export function ArchiveCoverageCard({
  report,
  format,
  content,
}: {
  report: IndexStatusReport;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex.archive');
  const { archive } = report;
  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      <CoverageRow
        label={t('notices')}
        indexed={archive.noticesIndexed}
        total={archive.noticesTotal}
        format={format}
        content={content}
      />
      <CoverageRow
        label={t('documents')}
        indexed={archive.documentsIndexed}
        total={archive.documentsTotal}
        format={format}
        content={content}
      />
    </SectionCard>
  );
}

export interface BreakdownRow {
  key: string;
  label: ReactNode;
  count: number;
}

/** Counts of one breakdown with each row's share of the total. */
export function BreakdownCard({
  title,
  heading,
  rows,
  format,
  content,
}: {
  title: string;
  /** Header of the first column. */
  heading: string;
  rows: readonly BreakdownRow[];
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex.breakdown');
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <SectionCard title={title} flush>
      {rows.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">{t('empty')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{title}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{heading}</TableHead>
              <TableHead className="text-right">{t('count')}</TableHead>
              <TableHead className="text-right">{t('share')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key}>
                <TableCell>{row.label}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {format.number(row.count)}
                </TableCell>
                <TableCell className="text-muted-foreground text-right tabular-nums">
                  {content.percent(row.count, total)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}
