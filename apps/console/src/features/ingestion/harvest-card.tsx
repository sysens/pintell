'use client';

import type { HarvestActionInput } from '@pintell/api-client';
import { HARVEST_MODES, type HarvestMode, type HarvestReport } from '@pintell/contracts';
import { KeyValueList, StatTile } from '@pintell/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { QueryError } from '@/components/feedback/query-error';
import { harvestBody } from '@/features/pipeline-actions/action-bodies';
import { ActionGroup, ChoiceField, FieldRow, TextField } from '@/features/pipeline-actions/fields';
import { JobStatus } from '@/features/pipeline-actions/job-status';
import { useQueuedAction } from '@/features/pipeline-actions/use-pipeline-actions';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';

import { HarvestFailures } from './harvest-failures';

function HarvestTiles({ report, format }: { report: HarvestReport; format: Formatters }) {
  const t = useTranslations('consoleIngestion.operations.harvest.tiles');
  const tValue = useTranslations('consoleLayout.value');
  const share = (count: number) =>
    report.total === 0
      ? undefined
      : t('share', {
          percent: tValue('percent', {
            value: format.number(Math.round((count / report.total) * 1000) / 10),
          }),
        });
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatTile
        label={t('registered')}
        value={format.number(report.total)}
        description={t('pending', { count: format.number(report.pending) })}
      />
      <StatTile
        label={t('reachable')}
        value={
          report.reachableRate === null
            ? t('nothingTried')
            : tValue('percent', {
                value: format.number(Math.round(report.reachableRate * 1000) / 10),
              })
        }
        description={t('reachableHint', {
          fetched: format.number(report.fetched),
          attempted: format.number(report.attempted),
        })}
      />
      <StatTile
        label={t('accessDenied')}
        value={format.number(report.accessDenied)}
        description={share(report.accessDenied)}
      />
      <StatTile
        label={t('unreachable')}
        value={format.number(report.unreachable)}
        description={share(report.unreachable)}
      />
      <StatTile
        label={t('scanned')}
        value={format.number(report.scanned)}
        description={t('scannedHint')}
      />
      <StatTile
        label={t('noText')}
        value={format.number(report.noText)}
        description={share(report.noText)}
      />
      <StatTile
        label={t('rejected')}
        value={format.number(report.rejected)}
        description={share(report.rejected)}
      />
      <StatTile
        label={t('averageChars')}
        value={report.averageChars === null ? t('none') : format.number(report.averageChars)}
        description={t('dueNow', { count: format.number(report.dueNow) })}
      />
    </div>
  );
}

function HarvestForm({ onSettled }: { onSettled: () => void }) {
  const t = useTranslations('consoleIngestion.operations.harvest.run');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const api = useApi();
  const [mode, setMode] = useState<HarvestMode>('all');
  const [discoverLimit, setDiscoverLimit] = useState('');
  const [fetchLimit, setFetchLimit] = useState('');
  const run = useQueuedAction((input: HarvestActionInput) => api.console.actions.harvest(input));
  const result = harvestBody({ mode, discoverLimit, fetchLimit });
  const invalid = result.ok ? null : result.field;

  return (
    <ActionGroup heading={t('heading')} description={t('description')}>
      <FieldRow>
        <ChoiceField
          label={t('mode')}
          value={mode}
          options={HARVEST_MODES.map((value) => ({ value, label: t(`modes.${value}`) }))}
          onChange={setMode}
        />
        {mode === 'fetch' ? null : (
          <TextField
            numeric
            label={t('discoverLimit')}
            value={discoverLimit}
            placeholder={tSync('default')}
            error={invalid === 'discoverLimit' ? tSync('invalidCount') : null}
            onChange={setDiscoverLimit}
          />
        )}
        {mode === 'discover' ? null : (
          <TextField
            numeric
            label={t('fetchLimit')}
            value={fetchLimit}
            placeholder={tSync('default')}
            error={invalid === 'fetchLimit' ? tSync('invalidCount') : null}
            onChange={setFetchLimit}
          />
        )}
      </FieldRow>
      <div>
        <ConfirmActionButton
          mutation={run.mutation}
          variables={result.ok ? result.body : { mode }}
          disabled={!result.ok}
          icon={<PlayIcon aria-hidden="true" />}
          label={t('button')}
          title={t('confirmTitle')}
          description={t(`confirmBody.${mode}`)}
        />
      </div>
      <JobStatus accepted={run.accepted} onSettled={onSettled} />
    </ActionGroup>
  );
}

/** The linked-document corpus (legacy `harvest_documents --status`) and its manual runs. */
export function HarvestCard({ format }: { format: Formatters }) {
  const t = useTranslations('consoleIngestion.operations.harvest');
  const tKind = useTranslations('enums.documentKind');
  const api = useApi();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.harvest,
    queryFn: ({ signal }) => api.console.harvestReport({ signal }),
  });
  const report = query.data;

  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      {query.isError && report === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : null}
      {report === undefined ? null : (
        <>
          {report.scheduled ? null : (
            <p className="text-muted-foreground text-xs">{t('unscheduled')}</p>
          )}
          <HarvestTiles report={report} format={format} />
          <KeyValueList
            items={report.byKind.map((bucket) => ({
              id: bucket.value,
              label: tKind(bucket.value),
              value: format.number(bucket.count),
            }))}
          />
          <HarvestFailures failures={report.recentFailures} format={format} />
        </>
      )}
      <HarvestForm
        onSettled={() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.harvest });
        }}
      />
    </SectionCard>
  );
}
