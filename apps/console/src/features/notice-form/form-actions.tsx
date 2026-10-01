'use client';

import { Button, cn } from '@pintell/ui';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useErrorText } from '@/components/feedback/use-feedback';

import { isDuplicateNotice, type UploadProgress } from './use-save-notice';

/** Why Save is unavailable right now: the notice's id is taken, or the check is running. */
export type SaveBlock = 'duplicate' | 'checking' | null;

/**
 * The save bar at the foot of the form: what stops saving (if anything), Cancel, and
 * Save. It stays in view while the operator scrolls through the long form; while files
 * go up after the save, it says which one.
 */
export function NoticeFormActions({
  creating,
  pending,
  progress,
  blockedBy,
  invalid,
  error,
  onCancel,
}: {
  creating: boolean;
  pending: boolean;
  progress: UploadProgress | null;
  blockedBy: SaveBlock;
  /** A save was attempted with problems still on the form. */
  invalid: boolean;
  error: Error | null;
  onCancel: () => void;
}) {
  const t = useTranslations('consoleNoticeForm');
  const errorText = useErrorText();

  let message: { text: string; alarming: boolean } | null = null;
  if (error !== null) {
    const { message: generic, reference } = errorText(error);
    const reason = isDuplicateNotice(error) ? t('status.duplicateNotice') : generic;
    message = {
      text: [t('status.saveFailed'), reason, reference].filter((part) => part !== null).join(' '),
      alarming: true,
    };
  } else if (blockedBy === 'duplicate') {
    message = { text: t('status.blockedDuplicate'), alarming: true };
  } else if (blockedBy === 'checking') {
    message = { text: t('status.blockedChecking'), alarming: false };
  } else if (invalid) {
    message = { text: t('status.invalid'), alarming: true };
  }

  return (
    <div className="bg-background shadow-card sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
      <p
        aria-live="polite"
        className={cn(
          'min-w-0 flex-1 text-sm',
          message?.alarming === true ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {message?.text}
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={pending || blockedBy !== null}>
          {pending ? (
            <>
              <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
              {progress === null ? t('actions.saving') : t('actions.uploading', { ...progress })}
            </>
          ) : creating ? (
            t('actions.create')
          ) : (
            t('actions.save')
          )}
        </Button>
      </div>
    </div>
  );
}
