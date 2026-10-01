'use client';

import type { ArchiveProgress } from '@pintell/contracts';
import { Button, KeyValueList, Progress } from '@pintell/ui';
import { ArrowRightIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ToneBadge, type Tone } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';

/** How far the World Bank archive walk has come. */
export function ArchiveCard({
  archive,
  format,
  canManage,
}: {
  archive: ArchiveProgress;
  format: Formatters;
  canManage: boolean;
}) {
  const t = useTranslations('consoleDashboard.archive');
  const tValue = useTranslations('consoleLayout.value');
  const state: { label: string; tone: Tone } = archive.complete
    ? { label: t('complete'), tone: 'success' }
    : archive.enabled
      ? { label: t('importing'), tone: 'info' }
      : { label: t('disabled'), tone: 'neutral' };
  const percent = Math.round(archive.percent * 10) / 10;

  return (
    <SectionCard
      title={t('title')}
      description={t('description', {
        completed: format.number(archive.partitionsCompleted),
        total: format.number(archive.partitionsTotal),
      })}
      actions={
        canManage ? (
          <Button asChild variant="ghost" size="sm">
            <Link href="/ingestion/backfill">
              {t('manage')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        ) : null
      }
      contentClassName="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-end justify-between gap-3">
          <span className="text-heading text-[1.625rem] leading-none font-semibold tracking-[-0.02em] tabular-nums">
            {tValue('percent', { value: format.number(percent) })}
          </span>
          <ToneBadge tone={state.tone}>
            <span className="sr-only">{t('state')}: </span>
            {state.label}
          </ToneBadge>
        </div>
        <Progress value={archive.percent} aria-label={t('progress')} className="h-2" />
      </div>
      <KeyValueList
        items={[
          { id: 'stored', label: t('stored'), value: format.number(archive.noticesStored) },
          {
            id: 'upstream',
            label: t('upstream'),
            value:
              archive.upstreamTotal === null ? t('unknown') : format.number(archive.upstreamTotal),
          },
          { id: 'walked', label: t('walked'), value: format.number(archive.rowsWalked) },
          { id: 'pending', label: t('pending'), value: format.number(archive.partitionsPending) },
        ]}
      />
    </SectionCard>
  );
}
