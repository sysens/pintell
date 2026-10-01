'use client';

import type { ComplianceStatus } from '@pintell/contracts';
import {
  Button,
  KeyValueList,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ToneBadge } from '@/components/data/tone-badge';
import type { ContentFormatters } from '@/features/content-shared/format';
import { REVIEW_QUEUE_HREF } from '@/features/content-shared/links';
import type { Formatters } from '@/lib/format/use-format';

/** How extraction is configured here: schedule, batch, model, and the layers it runs. */
export function SettingsCard({ status, format }: { status: ComplianceStatus; format: Formatters }) {
  const t = useTranslations('consolePipeline.compliance.settings');
  const tLayer = useTranslations('enums.extractionLayer');
  return (
    <SectionCard title={t('title')} contentClassName="flex flex-col gap-4">
      <KeyValueList
        items={[
          {
            id: 'auto',
            label: t('autoExtract'),
            value: (
              <ToneBadge tone={status.autoExtract ? 'success' : 'warning'}>
                {status.autoExtract ? t('on') : t('off')}
              </ToneBadge>
            ),
          },
          { id: 'batch', label: t('batchSize'), value: format.number(status.batchSize) },
          {
            id: 'model',
            label: t('model'),
            value: status.modelAvailable ? t('modelAvailable') : t('modelMissing'),
          },
          {
            id: 'checked',
            label: t('checkedAt'),
            value: <time dateTime={status.checkedAt}>{format.dateTime(status.checkedAt)}</time>,
          },
        ]}
      />
      <Table>
        <TableCaption className="sr-only">{t('layersCaption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('layer')}</TableHead>
            <TableHead>{t('layerState')}</TableHead>
            <TableHead>{t('layerModel')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {status.layers.map((row) => (
            <TableRow key={row.layer}>
              <TableCell>
                <div className="flex flex-col">
                  <span className="font-mono text-xs font-semibold">{row.layer}</span>
                  <span className="text-muted-foreground text-xs">{tLayer(row.layer)}</span>
                </div>
              </TableCell>
              <TableCell>
                <ToneBadge tone={row.enabled ? 'success' : 'neutral'}>
                  {row.enabled ? t('enabled') : t('disabled')}
                </ToneBadge>
              </TableCell>
              <TableCell>
                {row.model === null ? (
                  <span className="text-muted-foreground text-xs">{t('noLayerModel')}</span>
                ) : (
                  <span className="font-mono text-xs break-all">{row.model}</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SectionCard>
  );
}

/** Every run so far, what it cost, and the review work it left behind. */
export function RunTotalsCard({
  status,
  format,
  content,
  canReview,
}: {
  status: ComplianceStatus;
  format: Formatters;
  content: ContentFormatters;
  canReview: boolean;
}) {
  const t = useTranslations('consolePipeline.compliance.totals');
  const { runs, reviewQueue } = status;
  return (
    <SectionCard
      title={t('title')}
      actions={
        canReview ? (
          <Button asChild variant="outline" size="sm">
            <Link href={REVIEW_QUEUE_HREF}>{t('openQueue')}</Link>
          </Button>
        ) : null
      }
    >
      <KeyValueList
        items={[
          { id: 'total', label: t('runs'), value: format.number(runs.total) },
          {
            id: 'failed',
            label: t('failed'),
            value: (
              <span className={runs.failed > 0 ? 'text-destructive font-semibold' : undefined}>
                {format.number(runs.failed)}
              </span>
            ),
          },
          {
            id: 'degraded',
            label: t('degraded'),
            value: (
              <span className={runs.degraded > 0 ? 'font-semibold' : undefined}>
                {format.number(runs.degraded)}
              </span>
            ),
          },
          { id: 'cost', label: t('cost'), value: content.usd(runs.costUsd) },
          {
            id: 'last',
            label: t('lastRun'),
            value:
              runs.lastRunAt === null ? (
                t('never')
              ) : (
                <time dateTime={runs.lastRunAt}>{format.dateTime(runs.lastRunAt)}</time>
              ),
          },
          {
            id: 'review',
            label: t('reviewPending'),
            value: (
              <span className={reviewQueue.pending > 0 ? 'font-semibold' : undefined}>
                {t('reviewPendingValue', { count: reviewQueue.pending })}
              </span>
            ),
          },
        ]}
      />
    </SectionCard>
  );
}
