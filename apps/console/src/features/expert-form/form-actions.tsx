'use client';

import { Button, cn } from '@pintell/ui';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useErrorText } from '@/components/feedback/use-feedback';

import { photoIssueOf } from './photo-error';

/** Why Save is unavailable right now, most pressing first. */
export type SaveBlock = 'upload' | 'duplicate' | 'checking' | null;

/**
 * The save bar at the foot of the form: what stops saving (if anything), Cancel, and
 * Save. It stays in view while the operator scrolls through a long CV.
 */
export function FormActions({
  creating,
  pending,
  blockedBy,
  invalid,
  error,
  onCancel,
}: {
  creating: boolean;
  pending: boolean;
  blockedBy: SaveBlock;
  /** A save was attempted with problems still on the form. */
  invalid: boolean;
  error: Error | null;
  onCancel: () => void;
}) {
  const t = useTranslations('consoleExpertForm');
  const errorText = useErrorText();

  let message: { text: string; alarming: boolean } | null = null;
  if (error !== null) {
    const { message: generic, reference } = errorText(error);
    const photo = photoIssueOf(error);
    const reason = photo === null ? generic : t(`status.photo.${photo}`);
    message = {
      text: [t('status.saveFailed'), reason, reference].filter((part) => part !== null).join(' '),
      alarming: true,
    };
  } else if (blockedBy === 'upload') {
    message = { text: t('status.blockedUpload'), alarming: false };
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
              {t('actions.saving')}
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
