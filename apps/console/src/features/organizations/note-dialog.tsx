'use client';

import { Label, Textarea } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';

const NOTE_MAX = 1000;

/**
 * The rejection dialog: the vendor is shown the note, so it is required (the API refuses a
 * rejection without one) and bounded like the API bounds it.
 */
export function RejectNoteDialog({
  open,
  onOpenChange,
  title,
  description,
  pending,
  onReject,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  pending: boolean;
  /** Called with the trimmed note; `done` closes the dialog and clears the note. */
  onReject: (note: string, done: () => void) => void;
}) {
  const t = useTranslations('consoleOrganizations.decision');
  const tCommon = useTranslations();
  const noteId = useId();
  const hintId = useId();
  const [note, setNote] = useState('');
  const trimmed = note.trim();
  const tooLong = trimmed.length > NOTE_MAX;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={t('reject')}
      cancelLabel={tCommon('common.action.cancel')}
      pendingLabel={tCommon('consoleLayout.confirm.working')}
      pending={pending}
      destructive
      confirmDisabled={trimmed.length === 0 || tooLong}
      onConfirm={() => {
        onReject(trimmed, () => {
          onOpenChange(false);
          setNote('');
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={noteId}>{t('note')}</Label>
        <Textarea
          id={noteId}
          value={note}
          required
          rows={4}
          aria-describedby={hintId}
          aria-invalid={tooLong}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        <p
          id={hintId}
          className={tooLong ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}
        >
          {tooLong ? t('noteTooLong') : trimmed.length === 0 ? t('noteRequired') : t('noteHint')}
        </p>
      </div>
    </ConfirmDialog>
  );
}
