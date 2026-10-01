'use client';

import { Alert, AlertDescription, Button } from '@pintell/ui';
import { CircleAlertIcon, LoaderCircleIcon, RotateCcwIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { settledClaims, type LiveAnswer } from '@/lib/chat/stream-reducer';

import { ChatAnswerView } from './chat-answer-view';
import { AnswerFrame, QuestionBubble } from './chat-message';

/** The question just asked and its answer as it is written, with the pipeline stage announced politely. */
export function LiveTurn({ live, onRetry }: { live: LiveAnswer; onRetry: () => void }) {
  const t = useTranslations('webChat.thread');
  const stages = useTranslations('enums.chatStage');
  const errors = useTranslations('errors.code');
  const stageText =
    live.status === 'done'
      ? t('ready')
      : live.status === 'failed'
        ? ''
        : live.stage === 'reading' && live.reading !== null
          ? t('reading', { count: live.reading })
          : live.stage === null
            ? t('sending')
            : stages(live.stage);
  return (
    <>
      <QuestionBubble text={live.question} />
      <AnswerFrame label={t('answer')} busy={live.status === 'streaming'}>
        <p
          role="status"
          className="text-muted-foreground flex min-h-4 items-center gap-1.5 text-xs font-medium"
        >
          {live.status === 'streaming' ? (
            <LoaderCircleIcon aria-hidden="true" className="size-3.5 animate-spin" />
          ) : null}
          {stageText}
        </p>
        <ChatAnswerView
          claims={settledClaims(live.claims)}
          sources={live.sources}
          draft={live.draft?.text ?? null}
          streaming={live.status === 'streaming'}
          unsupportedClaims={live.message?.unsupportedClaims ?? 0}
          retrieval={live.message?.retrieval ?? null}
          degradedReason={live.degradedReason}
          unanswered={live.message?.unanswered ?? null}
        />
        {live.status === 'failed' &&
        live.error !== null &&
        live.error.code !== 'quota_exhausted' ? (
          <Alert variant="destructive" role="alert">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-destructive-foreground">{errors(live.error.code)}</span>
              <Button size="sm" variant="outline" onClick={onRetry}>
                <RotateCcwIcon aria-hidden="true" />
                {t('retry')}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
      </AnswerFrame>
    </>
  );
}
