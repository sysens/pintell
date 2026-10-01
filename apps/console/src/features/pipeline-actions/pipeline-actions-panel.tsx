'use client';

import { PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { useHasModule } from '@/lib/access/context';

import { optionalCount } from './action-bodies';
import { BackfillForm, EnrichForm } from './backfill-form';
import { ActionGroup, CheckOption, TextField } from './fields';
import { SyncForm } from './sync-form';
import { usePipelineActions } from './use-pipeline-actions';

/** The batch of open notices the extraction sweep reads; the job's own bounds apply. */
const EXTRACT_MAX = 200;

function ExtractGroup({
  mutation,
}: {
  mutation: ReturnType<typeof usePipelineActions>['extract'];
}) {
  const t = useTranslations('consoleIngestion.actions.extract');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const [force, setForce] = useState(false);
  const [limitText, setLimitText] = useState('');
  const limit = optionalCount(limitText);
  const invalid =
    limit !== undefined && !(Number.isInteger(limit) && limit >= 1 && limit <= EXTRACT_MAX);

  return (
    <ActionGroup heading={t('heading')}>
      <TextField
        numeric
        label={t('limit')}
        value={limitText}
        placeholder={tSync('default')}
        error={invalid ? t('limitInvalid', { max: EXTRACT_MAX }) : null}
        onChange={setLimitText}
      />
      <CheckOption checked={force} onChange={setForce}>
        {t('force')}
      </CheckOption>
      <div>
        <ConfirmActionButton
          mutation={mutation}
          variables={{ force, ...(limit === undefined || invalid ? {} : { limit }) }}
          disabled={invalid}
          destructive={force}
          icon={<PlayIcon aria-hidden="true" />}
          label={t('button')}
          title={t('confirmTitle')}
          description={force ? t('confirmBodyForce') : t('confirmBody')}
        />
      </div>
    </ActionGroup>
  );
}

/**
 * Manual triggers: sync per source, archive backfill, enrichment steps (module
 * `ingestion`) and requirement extraction (module `compliance`). Every trigger asks
 * first; every value the jobs accept can be set (legacy `SystemPage`).
 */
export function PipelineActionsPanel() {
  const t = useTranslations('consoleIngestion.actions');
  const canIngest = useHasModule('ingestion');
  const canExtract = useHasModule('compliance');
  const actions = usePipelineActions();

  if (!canIngest && !canExtract) {
    return null;
  }

  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      {canIngest ? (
        <>
          <SyncForm mutation={actions.sync} />
          <BackfillForm mutation={actions.backfill} />
          <EnrichForm mutation={actions.enrich} />
        </>
      ) : null}
      {canExtract ? <ExtractGroup mutation={actions.extract} /> : null}
    </SectionCard>
  );
}
