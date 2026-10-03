'use client';

import { isApiRequestError } from '@pintell/api-client';
import { Button, cn, Progress } from '@pintell/ui';
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon, XIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { useApiErrorMessage } from '@/lib/api/browser';
import { formatPercent } from '@/lib/format/numbers';
import { UploadTransferError } from '@/lib/uploads/put-with-progress';
import type { UploadFailure } from '@/lib/uploads/upload-flow';
import type { UploadTask } from '@/lib/uploads/use-upload-tasks';

function useFailureText(): (failure: UploadFailure) => string {
  const t = useTranslations('webCompliance.upload');
  const errors = useTranslations('errors.code');
  const describe = useApiErrorMessage();
  return (failure) => {
    switch (failure.kind) {
      case 'file':
        return t(`problem.${failure.problem}`);
      case 'document':
        return failure.document.error === null
          ? t('processingFailed')
          : errors(failure.document.error.code);
      case 'request':
        if (failure.error instanceof UploadTransferError) {
          return t('transferFailed');
        }
        return isApiRequestError(failure.error) ? describe(failure.error) : t('transferFailed');
    }
  };
}

/**
 * One upload in progress or just finished, with the stage the vendor is
 * waiting for spelled out (announced politely as it changes).
 */
export function UploadTaskRow({
  task,
  onDismiss,
}: {
  task: UploadTask;
  onDismiss: (taskId: string) => void;
}) {
  const t = useTranslations('webCompliance.upload');
  const stages = useTranslations('enums.documentStage');
  const locale = useLocale();
  const failureText = useFailureText();
  const { state } = task;

  let text: string;
  switch (state.phase) {
    case 'preparing':
      text = t('preparing');
      break;
    case 'uploading':
      text = t('uploading', {
        share: formatPercent(state.total > 0 ? state.loaded / state.total : 0, locale),
      });
      break;
    case 'completing':
      text = t('completing');
      break;
    case 'processing':
      text = t('processing', { stage: stages(state.document.stage) });
      break;
    case 'done': {
      const found = state.document.extraction?.requirementsFound ?? null;
      text =
        state.document.status === 'no_text'
          ? t(`noText.${state.document.noTextReason ?? 'unreadable'}`)
          : found === null
            ? t('done')
            : t('doneFound', { count: found });
      break;
    }
    case 'failed':
      text = t('failed', { reason: failureText(state.failure) });
      break;
  }

  const busy = state.phase !== 'done' && state.phase !== 'failed';
  const Icon =
    state.phase === 'failed'
      ? CircleAlertIcon
      : state.phase === 'done'
        ? CircleCheckIcon
        : LoaderCircleIcon;
  return (
    <li className="bg-subtle flex flex-col gap-1.5 rounded-md border px-3 py-2">
      <div className="flex items-start gap-2">
        <Icon
          aria-hidden="true"
          className={cn(
            'mt-0.5 size-4 shrink-0',
            busy && 'text-link animate-spin',
            state.phase === 'done' && 'text-success-foreground',
            state.phase === 'failed' && 'text-destructive',
          )}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xs font-semibold" title={task.label}>
            {task.label}
          </span>
          <span
            role="status"
            className={cn(
              'text-xs',
              state.phase === 'failed' ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {text}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-6"
          onClick={() => {
            onDismiss(task.id);
          }}
          aria-label={busy ? t('cancel', { name: task.label }) : t('dismiss', { name: task.label })}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      {state.phase === 'uploading' ? (
        <Progress
          value={state.loaded}
          max={state.total > 0 ? state.total : 1}
          aria-label={t('progressLabel', { name: task.label })}
        />
      ) : null}
    </li>
  );
}
