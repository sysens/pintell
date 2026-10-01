'use client';

import type { ConsoleOrganization } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { CircleCheckIcon, CircleXIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';

import { RejectNoteDialog } from './note-dialog';
import { useReviewOrganizations } from './use-organization-mutations';

/**
 * Actions for the organizations ticked in the list: confirm them all, or reject them all
 * with one note. Shown only while something is selected.
 */
export function BulkReviewBar({
  selected,
  onClear,
}: {
  selected: readonly ConsoleOrganization[];
  onClear: () => void;
}) {
  const t = useTranslations('consoleOrganizations.bulk');
  const [rejecting, setRejecting] = useState(false);
  const review = useReviewOrganizations(onClear);
  if (selected.length === 0) {
    return null;
  }
  const ids = selected.map((organization) => organization.id);
  const names = selected.map((organization) => organization.name).join(', ');

  return (
    <div
      role="region"
      aria-label={t('label')}
      className="bg-background shadow-card sticky top-16 z-20 flex flex-wrap items-center gap-2 rounded-lg border px-4 py-2.5"
    >
      <span className="text-sm font-semibold" aria-live="polite">
        {t('selected', { count: selected.length })}
      </span>
      <ConfirmActionButton
        mutation={review}
        variables={{ ids, status: 'confirmed' }}
        variant="success"
        icon={<CircleCheckIcon aria-hidden="true" />}
        label={t('confirm')}
        title={t('confirmTitle', { count: selected.length })}
        description={
          <>
            <span className="block">{t('confirmBody')}</span>
            <span className="text-muted-foreground mt-2 block text-xs break-words">{names}</span>
          </>
        }
      />
      <Button
        variant="outline"
        size="sm"
        className="text-destructive"
        onClick={() => {
          setRejecting(true);
        }}
      >
        <CircleXIcon aria-hidden="true" />
        {t('reject')}
      </Button>
      <Button variant="ghost" size="sm" onClick={onClear}>
        <XIcon aria-hidden="true" />
        {t('clear')}
      </Button>
      <RejectNoteDialog
        open={rejecting}
        onOpenChange={setRejecting}
        title={t('rejectTitle', { count: selected.length })}
        description={
          <>
            <span className="block">{t('rejectBody')}</span>
            <span className="text-muted-foreground mt-2 block text-xs break-words">{names}</span>
          </>
        }
        pending={review.isPending}
        onReject={(note, done) => {
          review.mutate({ ids, status: 'rejected', note }, { onSuccess: done });
        }}
      />
    </div>
  );
}
