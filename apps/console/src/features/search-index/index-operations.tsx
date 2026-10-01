'use client';

import type { NeighboursActionInput, ReindexActionInput } from '@pintell/api-client';
import {
  type ConsoleIndexStatus,
  neighboursReportSchema,
  REINDEX_KINDS,
  type ReindexKind,
  reindexReportSchema,
} from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { useQueryClient } from '@tanstack/react-query';
import { NetworkIcon, PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { neighboursBody, reindexBody } from '@/features/pipeline-actions/action-bodies';
import {
  ActionGroup,
  CheckOption,
  ChoiceField,
  FieldRow,
  TextField,
} from '@/features/pipeline-actions/fields';
import { JobStatus } from '@/features/pipeline-actions/job-status';
import { useQueuedAction } from '@/features/pipeline-actions/use-pipeline-actions';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';

function ReindexForm({ format, onSettled }: { format: Formatters; onSettled: () => void }) {
  const t = useTranslations('consolePipeline.searchIndex.reindex');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const api = useApi();
  const [kind, setKind] = useState<ReindexKind>('all');
  const [focus, setFocus] = useState(false);
  const [limit, setLimit] = useState('');
  const [dryRun, setDryRun] = useState(true);
  const [continueUntilDone, setContinue] = useState(false);
  const run = useQueuedAction((input: ReindexActionInput) => api.console.actions.reindex(input));
  const result = reindexBody({ kind, focus, limit, dryRun, continueUntilDone });
  const scope = `${t(`kinds.${kind}`)}, ${focus ? t('focusScope') : t('mirrorScope')}`;

  return (
    <ActionGroup heading={t('heading')} description={t('description')}>
      <FieldRow>
        <ChoiceField
          label={t('kind')}
          value={kind}
          options={REINDEX_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
          onChange={setKind}
        />
        <TextField
          numeric
          label={t('limit')}
          value={limit}
          placeholder={tSync('default')}
          error={!result.ok && result.field === 'limit' ? tSync('invalidCount') : null}
          onChange={setLimit}
        />
      </FieldRow>
      <CheckOption checked={focus} onChange={setFocus}>
        {t('focus')}
      </CheckOption>
      <CheckOption checked={dryRun} onChange={setDryRun}>
        {t('dryRun')}
      </CheckOption>
      <CheckOption checked={!dryRun && continueUntilDone} disabled={dryRun} onChange={setContinue}>
        {t('continue')}
      </CheckOption>
      <div>
        <ConfirmActionButton
          mutation={run.mutation}
          variables={result.ok ? result.body : {}}
          disabled={!result.ok}
          icon={<PlayIcon aria-hidden="true" />}
          label={dryRun ? t('buttonDryRun') : t('button')}
          title={dryRun ? t('confirmTitleDryRun') : t('confirmTitle')}
          description={dryRun ? t('confirmBodyDryRun', { scope }) : t('confirmBody', { scope })}
        />
      </div>
      <JobStatus accepted={run.accepted} onSettled={onSettled}>
        {(job) => {
          const parsed = reindexReportSchema.safeParse(job.result);
          if (!parsed.success) {
            return null;
          }
          const report = parsed.data;
          return (
            <KeyValueList
              items={[
                {
                  id: 'queued',
                  label: report.dryRun ? t('report.wouldQueue') : t('report.queued'),
                  value: t('report.sources', {
                    notices: format.number(report.notices),
                    documents: format.number(report.documents),
                  }),
                },
                {
                  id: 'pending',
                  label: t('report.pending'),
                  value: t('report.sources', {
                    notices: format.number(report.pendingNotices),
                    documents: format.number(report.pendingDocuments),
                  }),
                },
                ...(report.stoppedEarly === null
                  ? []
                  : [
                      {
                        id: 'stopped',
                        label: t('report.stopped'),
                        value: t(`report.stoppedReason.${report.stoppedEarly}`),
                      },
                    ]),
                ...(report.continued
                  ? [{ id: 'next', label: t('report.next'), value: t('report.continued') }]
                  : []),
              ]}
            />
          );
        }}
      </JobStatus>
    </ActionGroup>
  );
}

function NeighboursForm({ format, onSettled }: { format: Formatters; onSettled: () => void }) {
  const t = useTranslations('consolePipeline.searchIndex.neighbours');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const api = useApi();
  const [everywhere, setEverywhere] = useState(false);
  const [recompute, setRecompute] = useState(false);
  const [limit, setLimit] = useState('');
  const [continueUntilDone, setContinue] = useState(false);
  const run = useQueuedAction((input: NeighboursActionInput) =>
    api.console.actions.neighbours(input),
  );
  const result = neighboursBody({ everywhere, recompute, limit, continueUntilDone });

  return (
    <ActionGroup heading={t('heading')} description={t('description')}>
      <TextField
        numeric
        label={t('limit')}
        value={limit}
        placeholder={tSync('default')}
        error={!result.ok && result.field === 'limit' ? tSync('invalidCount') : null}
        onChange={setLimit}
      />
      <CheckOption checked={everywhere} onChange={setEverywhere}>
        {t('everywhere')}
      </CheckOption>
      <CheckOption checked={recompute} onChange={setRecompute}>
        {t('recompute')}
      </CheckOption>
      <CheckOption checked={continueUntilDone} onChange={setContinue}>
        {t('continue')}
      </CheckOption>
      <div>
        <ConfirmActionButton
          mutation={run.mutation}
          variables={result.ok ? result.body : {}}
          disabled={!result.ok}
          icon={<NetworkIcon aria-hidden="true" />}
          label={t('button')}
          title={t('confirmTitle')}
          description={recompute ? t('confirmBodyRecompute') : t('confirmBody')}
        />
      </div>
      <JobStatus accepted={run.accepted} onSettled={onSettled}>
        {(job) => {
          const parsed = neighboursReportSchema.safeParse(job.result);
          return parsed.success ? (
            <p className="text-sm">
              {t('report', { queued: format.number(parsed.data.queued) })}
              {parsed.data.continued ? ` ${t('reportContinued')}` : null}
            </p>
          ) : null;
        }}
      </JobStatus>
    </ActionGroup>
  );
}

/**
 * Index operations (legacy `archive_to_qdrant`, `compute_similar_awards`): similar-award
 * coverage, a costed re-index of a scope, and neighbours in bulk.
 */
export function IndexOperationsCard({
  report,
  format,
}: {
  report: ConsoleIndexStatus;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex.operations');
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.index });
  };
  const { neighbours } = report;
  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      <KeyValueList
        items={[
          {
            id: 'mirror',
            label: t('coverageMirror'),
            value: t('coverageValue', {
              current: format.number(neighbours.current),
              eligible: format.number(neighbours.eligible),
            }),
          },
          {
            id: 'focus',
            label: t('coverageFocus'),
            value: t('coverageValue', {
              current: format.number(neighbours.focusCurrent),
              eligible: format.number(neighbours.focusEligible),
            }),
          },
          {
            id: 'computed',
            label: t('lastComputed'),
            value:
              neighbours.lastComputedAt === null
                ? t('never')
                : format.dateTime(neighbours.lastComputedAt),
          },
          {
            id: 'version',
            label: t('algoVersion'),
            value: t('algoValue', { version: neighbours.algoVersion }),
          },
        ]}
      />
      <ReindexForm format={format} onSettled={refresh} />
      <NeighboursForm format={format} onSettled={refresh} />
    </SectionCard>
  );
}
