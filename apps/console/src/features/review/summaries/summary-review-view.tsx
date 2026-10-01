'use client';

import type { ConsoleSummaryDetail } from '@pintell/contracts';
import { Button, Label, PageHeader, Textarea } from '@pintell/ui';
import { CircleCheckIcon, CircleXIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { BackLink, DetailPending } from '@/features/content-shared/detail-state';
import { useFormat } from '@/lib/format/use-format';

import { useNoticeHref } from '../shared/notice-cell';
import { ConfidenceValue, ReviewStatusBadge } from '../shared/requirement-badges';
import { SummaryEditor } from './summary-editor';
import {
  approvalBody,
  draftOf,
  draftProblem,
  isCorrection,
  type SummaryDraft,
} from './summary-draft';
import { useSummary, useSummaryReview } from './use-summaries';

const QUEUE = '/review/summaries';
const NOTE_MAX = 1000;

function Decisions({ detail, draft }: { detail: ConsoleSummaryDetail; draft: SummaryDraft }) {
  const t = useTranslations('consoleReview.summaries.decision');
  const tCommon = useTranslations();
  const router = useRouter();
  const noteId = useId();
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [note, setNote] = useState('');
  const review = useSummaryReview(detail.noticeId, () => {
    setDialog(null);
    router.push(QUEUE);
  });
  const body = approvalBody(detail, draft);
  const correcting = isCorrection(body);
  const problem = correcting ? draftProblem(draft) : null;
  const trimmed = note.trim();
  const common = {
    cancelLabel: tCommon('common.action.cancel'),
    pendingLabel: tCommon('consoleLayout.confirm.working'),
    pending: review.isPending,
    onOpenChange: (open: boolean) => {
      if (!open) {
        setDialog(null);
      }
    },
  };

  return (
    <div className="bg-background shadow-card sticky bottom-4 z-10 flex flex-wrap items-center gap-2 rounded-lg border px-4 py-3">
      <Button
        variant="success"
        size="sm"
        disabled={problem !== null}
        onClick={() => {
          setDialog('approve');
        }}
      >
        <CircleCheckIcon aria-hidden="true" />
        {correcting ? t('approveCorrected') : t('approve')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="text-destructive"
        onClick={() => {
          setDialog('reject');
        }}
      >
        <CircleXIcon aria-hidden="true" />
        {t('reject')}
      </Button>
      {problem === null ? null : (
        <p role="alert" className="text-destructive text-xs">
          {t(`problem.${problem}`)}
        </p>
      )}
      <ConfirmDialog
        {...common}
        open={dialog === 'approve'}
        title={correcting ? t('approveCorrectedTitle') : t('approveTitle')}
        description={correcting ? t('approveCorrectedBody') : t('approveBody')}
        confirmLabel={correcting ? t('approveCorrected') : t('approve')}
        onConfirm={() => {
          review.mutate(body);
        }}
      />
      <ConfirmDialog
        {...common}
        open={dialog === 'reject'}
        destructive
        title={t('rejectTitle')}
        description={t('rejectBody')}
        confirmLabel={t('reject')}
        confirmDisabled={trimmed.length === 0 || trimmed.length > NOTE_MAX}
        onConfirm={() => {
          review.mutate({ decision: 'rejected', note: trimmed });
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={noteId}>{t('note')}</Label>
          <Textarea
            id={noteId}
            rows={3}
            required
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}

function Loaded({ detail }: { detail: ConsoleSummaryDetail }) {
  const t = useTranslations('consoleReview.summaries.detail');
  const tShared = useTranslations('consoleReview.shared');
  const format = useFormat();
  const noticeHref = useNoticeHref()(detail.noticeId);
  const [draft, setDraft] = useState(() => draftOf(detail));
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={QUEUE} label={t('back')} />
      <PageHeader
        title={detail.noticeTitle === '' ? tShared('untitled') : detail.noticeTitle}
        meta={
          <>
            <span className="font-mono">{detail.noticeId}</span>
            <ReviewStatusBadge status={detail.reviewStatus} />
            {detail.extractionConfidence === null ? null : (
              <span className="inline-flex gap-1">
                {t('confidence')}
                <ConfidenceValue value={detail.extractionConfidence} format={format} />
              </span>
            )}
          </>
        }
        description={
          detail.reviewNote === null ? t('description') : t('note', { note: detail.reviewNote })
        }
        actions={
          noticeHref === null ? null : (
            <Button asChild variant="outline" size="sm">
              <Link href={noticeHref}>{t('openNotice')}</Link>
            </Button>
          )
        }
      />
      <SummaryEditor
        detail={detail}
        draft={draft}
        onChange={(patch) => {
          setDraft((current) => ({ ...current, ...patch }));
        }}
      />
      <Decisions detail={detail} draft={draft} />
    </div>
  );
}

/** One reading under review: correct it and approve it, approve it as read, or reject it. */
export function SummaryReviewView({ noticeId }: { noticeId: string }) {
  const t = useTranslations('consoleReview.summaries.detail');
  const query = useSummary(noticeId);
  if (query.data === undefined) {
    return (
      <DetailPending
        error={query.isError ? query.error : null}
        onRetry={() => void query.refetch()}
        header={<BackLink href={QUEUE} label={t('back')} />}
      />
    );
  }
  return <Loaded key={query.data.updatedAt} detail={query.data} />;
}
