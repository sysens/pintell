'use client';

import type { ClassifyActionInput } from '@pintell/api-client';
import {
  CLASSIFY_SCOPES,
  type ClassificationCoverage,
  type ClassifyScope,
} from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { QueryError } from '@/components/feedback/query-error';
import { classifyBody, noticeIdList } from '@/features/pipeline-actions/action-bodies';
import {
  ActionGroup,
  CheckOption,
  ChoiceField,
  FieldRow,
  TextAreaField,
  TextField,
} from '@/features/pipeline-actions/fields';
import { JobStatus } from '@/features/pipeline-actions/job-status';
import { useQueuedAction } from '@/features/pipeline-actions/use-pipeline-actions';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';

function Coverage({
  heading,
  coverage,
  format,
}: {
  heading: string;
  coverage: ClassificationCoverage;
  format: Formatters;
}) {
  const t = useTranslations('consoleIngestion.operations.classification.coverage');
  const tValue = useTranslations('consoleLayout.value');
  const tSource = useTranslations('enums.categorySource');
  const percent =
    coverage.notices === 0 ? 0 : Math.round((coverage.classified / coverage.notices) * 1000) / 10;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-heading text-sm font-bold">{heading}</h3>
      <KeyValueList
        items={[
          { id: 'notices', label: t('notices'), value: format.number(coverage.notices) },
          {
            id: 'classified',
            label: t('classified'),
            value: t('classifiedValue', {
              count: format.number(coverage.classified),
              percent: tValue('percent', { value: format.number(percent) }),
            }),
          },
          { id: 'unread', label: t('unread'), value: format.number(coverage.unread) },
          {
            id: 'lowConfidence',
            label: t('lowConfidence'),
            value: format.number(coverage.lowConfidence),
          },
          ...coverage.bySource.map((bucket) => ({
            id: `source-${bucket.value}`,
            label: t('bySource', { source: tSource(bucket.value) }),
            value: format.number(bucket.count),
          })),
        ]}
      />
    </section>
  );
}

function ClassifyForm({ onSettled }: { onSettled: () => void }) {
  const t = useTranslations('consoleIngestion.operations.classification.run');
  const tSync = useTranslations('consoleIngestion.actions.sync');
  const api = useApi();
  const [scope, setScope] = useState<ClassifyScope>('pending');
  const [limit, setLimit] = useState('');
  const [continueUntilDone, setContinue] = useState(false);
  const [rulesOnly, setRulesOnly] = useState(false);
  const [noticeIds, setNoticeIds] = useState('');
  const run = useQueuedAction((input: ClassifyActionInput) => api.console.actions.classify(input));
  const result = classifyBody({ scope, limit, continueUntilDone, rulesOnly, noticeIds });
  const invalid = result.ok ? null : result.field;
  const selected = scope === 'selected';

  return (
    <ActionGroup heading={t('heading')} description={t(`scopeHint.${scope}`)}>
      <FieldRow>
        <ChoiceField
          label={t('scope')}
          value={scope}
          options={CLASSIFY_SCOPES.map((value) => ({ value, label: t(`scopes.${value}`) }))}
          onChange={setScope}
        />
        {selected ? null : (
          <TextField
            numeric
            label={t('limit')}
            value={limit}
            placeholder={tSync('default')}
            error={invalid === 'limit' ? tSync('invalidCount') : null}
            onChange={setLimit}
          />
        )}
      </FieldRow>
      {selected ? (
        <TextAreaField
          label={t('noticeIds')}
          value={noticeIds}
          placeholder={t('noticeIdsPlaceholder')}
          error={invalid === 'noticeIds' ? t('noticeIdsInvalid') : null}
          onChange={setNoticeIds}
        />
      ) : (
        <CheckOption checked={continueUntilDone} onChange={setContinue}>
          {t('continue')}
        </CheckOption>
      )}
      <CheckOption
        checked={scope === 'reclassify' || rulesOnly}
        disabled={scope === 'reclassify'}
        onChange={setRulesOnly}
      >
        {t('rulesOnly')}
      </CheckOption>
      <div>
        <ConfirmActionButton
          mutation={run.mutation}
          variables={result.ok ? result.body : { scope }}
          disabled={!result.ok}
          icon={<PlayIcon aria-hidden="true" />}
          label={t('button')}
          title={t('confirmTitle')}
          description={
            selected
              ? t('confirmBodySelected', { count: noticeIdList(noticeIds).length })
              : t(`confirmBody.${scope}`)
          }
        />
      </div>
      <JobStatus accepted={run.accepted} onSettled={onSettled} />
    </ActionGroup>
  );
}

/**
 * Tender directions (legacy `enrich_tenders --status/--classify/--reclassify`): coverage of
 * the focus feed and of the whole mirror, and runs over either. Manual, AI and agent
 * labels are never overwritten by the rules.
 */
export function ClassificationCard({ format }: { format: Formatters }) {
  const t = useTranslations('consoleIngestion.operations.classification');
  const api = useApi();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.classification,
    queryFn: ({ signal }) => api.console.classificationReport({ signal }),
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
          <div className="grid gap-4 md:grid-cols-2">
            <Coverage heading={t('focus')} coverage={report.focus} format={format} />
            <Coverage heading={t('archive')} coverage={report.archive} format={format} />
          </div>
          <p className="text-muted-foreground text-xs">
            {!report.modelAvailable ? t('modelOff') : report.aiEnabled ? t('modelOn') : t('aiOff')}
          </p>
        </>
      )}
      <ClassifyForm
        onSettled={() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.classification });
        }}
      />
    </SectionCard>
  );
}
