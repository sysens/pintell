'use client';

import type { BackfillActionInput, EnrichActionInput } from '@pintell/api-client';
import { ENRICH_STEPS, type EnrichStep } from '@pintell/contracts';
import { PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  type ConfirmableMutation,
  ConfirmActionButton,
} from '@/components/feedback/confirm-action-button';

import { backfillBody, enrichBody } from './action-bodies';
import { ActionGroup, CheckOption, FieldRow, TextField } from './fields';

/** One archive slice now: the next pending partitions, or exactly one by its key. */
export function BackfillForm({ mutation }: { mutation: ConfirmableMutation<BackfillActionInput> }) {
  const t = useTranslations('consoleIngestion.actions.backfill');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const [partitionKey, setPartitionKey] = useState('');
  const [pages, setPages] = useState('');
  const [rows, setRows] = useState('');
  const result = backfillBody({ partitionKey, pages, rows });
  const invalid = result.ok ? null : result.field;
  const key = partitionKey.trim();

  return (
    <ActionGroup heading={t('heading')} description={t('description')}>
      <FieldRow>
        <TextField
          mono
          label={t('partitionKey')}
          value={partitionKey}
          placeholder={t('partitionKeyPlaceholder')}
          error={invalid === 'partitionKey' ? t('partitionKeyInvalid') : null}
          onChange={setPartitionKey}
        />
        <TextField
          numeric
          label={t('pages')}
          value={pages}
          placeholder={tSync('default')}
          error={invalid === 'pages' ? tSync('invalidCount') : null}
          onChange={setPages}
        />
        <TextField
          numeric
          label={tSync('rows')}
          value={rows}
          placeholder={tSync('default')}
          error={invalid === 'rows' ? tSync('invalidRows') : null}
          onChange={setRows}
        />
      </FieldRow>
      <div>
        <ConfirmActionButton
          mutation={mutation}
          variables={result.ok ? result.body : {}}
          disabled={!result.ok}
          icon={<PlayIcon aria-hidden="true" />}
          label={key === '' ? t('button') : t('buttonPartition')}
          title={t('confirmTitle')}
          description={
            key === '' ? t('confirmBody') : t('confirmBodyPartition', { partition: key })
          }
        />
      </div>
    </ActionGroup>
  );
}

/** The enrichment steps, each a job on the `enrich` queue, with a batch size per step. */
export function EnrichForm({ mutation }: { mutation: ConfirmableMutation<EnrichActionInput> }) {
  const t = useTranslations('consoleIngestion.actions.enrich');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const tEnums = useTranslations('enums');
  const [steps, setSteps] = useState<readonly EnrichStep[]>(['classify', 'parse_awards']);
  const [limit, setLimit] = useState('');
  const result = enrichBody(steps, limit);
  const stepLabels = steps.map((step) => tEnums(`enrichStep.${step}`)).join(', ');

  return (
    <ActionGroup heading={t('heading')}>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">{t('steps')}</legend>
        {ENRICH_STEPS.map((step) => (
          <CheckOption
            key={step}
            checked={steps.includes(step)}
            onChange={(checked) => {
              setSteps((current) =>
                ENRICH_STEPS.filter((item) => (item === step ? checked : current.includes(item))),
              );
            }}
          >
            {tEnums(`enrichStep.${step}`)}
          </CheckOption>
        ))}
      </fieldset>
      <TextField
        numeric
        label={t('limit')}
        value={limit}
        placeholder={tSync('default')}
        hint={t('limitHint')}
        error={!result.ok && result.field === 'limit' ? tSync('invalidCount') : null}
        onChange={setLimit}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ConfirmActionButton
          mutation={mutation}
          variables={result.ok ? result.body : { steps: [...steps] }}
          disabled={!result.ok}
          icon={<PlayIcon aria-hidden="true" />}
          label={t('button')}
          title={t('confirmTitle', { count: steps.length })}
          description={t('confirmBody', { steps: stepLabels })}
        />
        {steps.length === 0 ? (
          <p className="text-muted-foreground text-xs">{t('noneSelected')}</p>
        ) : null}
      </div>
    </ActionGroup>
  );
}
