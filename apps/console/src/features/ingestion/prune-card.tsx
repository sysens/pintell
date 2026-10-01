'use client';

import type { PruneActionInput } from '@pintell/api-client';
import { type ConsoleJob, type PruneResult, pruneResultSchema } from '@pintell/contracts';
import { Alert, AlertDescription, KeyValueList } from '@pintell/ui';
import { useQueryClient } from '@tanstack/react-query';
import { SearchCheckIcon, Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { OperatorStep, OperatorSteps } from '@/components/data/operator-steps';
import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { CheckOption } from '@/features/pipeline-actions/fields';
import { JobStatus } from '@/features/pipeline-actions/job-status';
import { useJob } from '@/features/pipeline-actions/use-job';
import { useQueuedAction } from '@/features/pipeline-actions/use-pipeline-actions';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';

function pruneResult(job: ConsoleJob | undefined): PruneResult | null {
  const parsed = pruneResultSchema.safeParse(job?.result);
  return job?.state === 'completed' && parsed.success ? parsed.data : null;
}

/** What a prune job reported: its refusal, the dry run's list, or what the apply removed. */
function PruneReportView({ result, format }: { result: PruneResult; format: Formatters }) {
  const t = useTranslations('consoleIngestion.operations.prune.report');
  if ('refused' in result) {
    return (
      <Alert variant="warning">
        <AlertDescription>{t(`refused.${result.reason}`)}</AlertDescription>
      </Alert>
    );
  }
  const countries = result.countries.length === 0 ? t('noCountries') : result.countries.join(', ');
  return (
    <KeyValueList
      items={[
        { id: 'group', label: t('group'), value: result.group },
        { id: 'scanned', label: t('scanned'), value: format.number(result.scanned) },
        { id: 'outOfScope', label: t('outOfScope'), value: format.number(result.outOfScope) },
        { id: 'countries', label: t('countries'), value: countries },
        ...(result.removed === undefined
          ? []
          : [
              {
                id: 'notices',
                label: t('removedNotices'),
                value: format.number(result.removed.notices),
              },
              {
                id: 'documents',
                label: t('removedDocuments'),
                value: t('documentsValue', {
                  documents: format.number(result.removed.documents),
                  blobs: format.number(result.removed.blobs),
                  failures: format.number(result.removed.blobFailures),
                }),
              },
              {
                id: 'projects',
                label: t('removedProjects'),
                value: format.number(result.removed.projects),
              },
              {
                id: 'partitions',
                label: t('removedPartitions'),
                value: format.number(result.removed.partitions),
              },
            ]),
      ]}
    />
  );
}

/**
 * The out-of-scope prune (L-07, legacy `prune_out_of_scope`) as two steps: a dry run lists
 * what would go; only that finished dry run can be applied, behind a destructive
 * confirmation, with the stored files kept on request (`--keep-blobs`). Irreversible:
 * VACUUM afterwards.
 */
export function PruneCard({ format }: { format: Formatters }) {
  const t = useTranslations('consoleIngestion.operations.prune');
  const api = useApi();
  const queryClient = useQueryClient();
  const [keepBlobs, setKeepBlobs] = useState(false);
  const run = (input: PruneActionInput) => api.console.actions.prune(input);
  const dryRun = useQueuedAction(run);
  const apply = useQueuedAction(run, [queryKeys.overview, queryKeys.partitions.all]);
  const dryRunJob = useJob(dryRun.accepted).data;
  const applyJob = useJob(apply.accepted).data;
  const listed = pruneResult(dryRunJob);
  const applicable =
    dryRun.accepted !== null && listed !== null && !('refused' in listed) && listed.outOfScope > 0;

  const listedCount = listed !== null && !('refused' in listed) ? listed.outOfScope : 0;
  const applied = pruneResult(applyJob) !== null;

  return (
    <SectionCard title={t('title')} description={t('description')}>
      <OperatorSteps active={applicable ? 2 : 1} label={t('title')}>
        <OperatorStep
          step={1}
          active={applicable ? 2 : 1}
          done={applicable}
          title={t('dryRun.heading')}
        >
          <div>
            <ConfirmActionButton
              mutation={dryRun.mutation}
              variables={{ apply: false }}
              icon={<SearchCheckIcon aria-hidden="true" />}
              label={t('dryRun.button')}
              title={t('dryRun.confirmTitle')}
              description={t('dryRun.confirmBody')}
            />
          </div>
          <JobStatus accepted={dryRun.accepted}>
            {(job) => {
              const result = pruneResult(job);
              return result === null ? null : <PruneReportView result={result} format={format} />;
            }}
          </JobStatus>
        </OperatorStep>
        <OperatorStep
          step={2}
          active={applicable ? 2 : 1}
          done={applied}
          last
          title={t('apply.heading')}
          description={applicable ? t('apply.ready') : t('apply.needsDryRun')}
        >
          <CheckOption checked={keepBlobs} onChange={setKeepBlobs} disabled={!applicable}>
            {t('apply.keepBlobs')}
          </CheckOption>
          <div>
            <ConfirmActionButton
              mutation={apply.mutation}
              variables={{ apply: true, keepBlobs, dryRunJobId: dryRun.accepted?.jobId }}
              disabled={!applicable}
              destructive
              icon={<Trash2Icon aria-hidden="true" />}
              label={t('apply.button')}
              title={t('apply.confirmTitle')}
              description={t('apply.confirmBody', {
                count: format.number(listedCount),
                files: keepBlobs ? t('apply.filesKept') : t('apply.filesDeleted'),
              })}
            />
          </div>
          <JobStatus
            accepted={apply.accepted}
            onSettled={() => {
              void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
            }}
          >
            {(job) => {
              const result = pruneResult(job);
              return result === null ? null : <PruneReportView result={result} format={format} />;
            }}
          </JobStatus>
        </OperatorStep>
      </OperatorSteps>
    </SectionCard>
  );
}
