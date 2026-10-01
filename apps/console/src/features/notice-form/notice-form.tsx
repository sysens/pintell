'use client';

import type { ConsoleNoticeDetail, ManualNoticeDocument } from '@pintell/contracts';
import { useTranslations } from 'next-intl';
import { useRef, useState, type SubmitEvent } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';
import { useLeaveWarning } from '@/features/expert-form/use-save-expert';

import { BasicsSection } from './basics-section';
import { BudgetSection } from './budget-section';
import type { FormBinding } from './controls';
import { DatesSection } from './dates-section';
import { DescriptionSection } from './description-section';
import { DocumentsSection } from './documents-section';
import type { NoticeDraft, PendingFile } from './draft';
import { EvaluationSection } from './evaluation-section';
import { NoticeFormActions, type SaveBlock } from './form-actions';
import type { BankNumberMode } from './funder-fields';
import { ParticipationSection } from './participation-section';
import { PositionsSection } from './positions-section';
import { ContactSection, ProjectSection } from './project-contact-sections';
import { SubmissionSection } from './submission-section';
import { useNoticeDuplicateCheck } from './use-duplicate-check';
import { useSaveNotice } from './use-save-notice';
import { checkDraft, visibleProblems } from './validate';

export interface NoticeFormProps {
  /** The manual notice being edited; null adds a new one. */
  noticeId: string | null;
  initialDraft: NoticeDraft;
  bankNumber: BankNumberMode;
  /** Documents the saved notice already has; empty while adding. */
  documents: readonly ManualNoticeDocument[];
  onSaved: (notice: ConsoleNoticeDetail) => void;
  onLeave: () => void;
}

/**
 * The manual tender form: every column of the notice model, title and country required.
 * The draft is checked with the contract's `manualNoticeInputSchema` on every change;
 * problems show next to their field once a save has been attempted. Saving is blocked
 * while the duplicate check finds a notice holding the id this one would take; a similar
 * title or reference only warns.
 */
export function NoticeForm({
  noticeId,
  initialDraft,
  bankNumber,
  documents,
  onSaved,
  onLeave,
}: NoticeFormProps) {
  const t = useTranslations('consoleNoticeForm');
  const tConfirm = useTranslations('consoleLayout.confirm');
  const [initial] = useState(initialDraft);
  const [draft, setDraft] = useState(initial);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const check = checkDraft(draft);
  const duplicate = useNoticeDuplicateCheck({
    title: draft.title,
    source: draft.source,
    bankNumber: bankNumber === 'editable' ? draft.bankNoticeNumber : '',
    excludeId: noticeId,
  });
  const save = useSaveNotice(noticeId, onSaved);
  const dirty = (draft !== initial || files.length > 0) && !save.isSuccess;
  useLeaveWarning(dirty);

  const blockedBy: SaveBlock =
    duplicate.status === 'found' && duplicate.blocking
      ? 'duplicate'
      : duplicate.status === 'checking'
        ? 'checking'
        : null;

  const form: FormBinding = {
    draft,
    problems: visibleProblems(check, submitted),
    patch: (change) => {
      setDraft((current) => ({ ...current, ...change }));
    },
    update: (change) => {
      setDraft((current) => ({ ...current, ...change(current) }));
    },
  };

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || blockedBy !== null) {
      return;
    }
    setSubmitted(true);
    if (!check.ok) {
      // After the problems render, take the operator to the first one.
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    save.mutate({ body: check.body, files });
  }

  return (
    <>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <BasicsSection form={form} duplicate={duplicate} bankNumber={bankNumber} />
        <DatesSection form={form} />
        <BudgetSection form={form} />
        <ProjectSection form={form} />
        <ContactSection form={form} />
        <DescriptionSection form={form} />
        <SubmissionSection form={form} />
        <EvaluationSection form={form} />
        <PositionsSection form={form} />
        <ParticipationSection form={form} />
        <DocumentsSection
          form={form}
          files={files}
          onFilesChange={(update) => {
            setFiles(update);
          }}
          saved={noticeId === null ? null : { noticeId, documents }}
        />
        <NoticeFormActions
          creating={noticeId === null}
          pending={save.isPending}
          progress={save.progress}
          blockedBy={blockedBy}
          invalid={submitted && !check.ok}
          error={save.error}
          onCancel={() => {
            if (dirty) {
              setConfirmLeave(true);
            } else {
              onLeave();
            }
          }}
        />
      </form>
      {/* Outside the form: the dialog's own form must not submit the notice form. */}
      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title={t('actions.discardTitle')}
        description={t('actions.discardBody')}
        confirmLabel={t('actions.discard')}
        cancelLabel={t('actions.keepEditing')}
        pendingLabel={tConfirm('working')}
        pending={false}
        destructive
        onConfirm={() => {
          setConfirmLeave(false);
          onLeave();
        }}
      />
    </>
  );
}
