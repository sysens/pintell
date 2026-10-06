'use client';

import type { AccountType } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { CircleCheckIcon, UndoIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { SaveIssue } from '@/lib/profile/save-issues';

import { SaveIssuesList } from './save-issues-list';

/**
 * The editor's sticky footer: whether everything is saved, why the last save
 * failed (field by field when the API named the fields), discard and save.
 */
export function SaveBar({
  accountType,
  dirty,
  pending,
  error,
  issues,
  onDiscard,
}: {
  accountType: AccountType;
  dirty: boolean;
  pending: boolean;
  /** The last save's failure in words, or null. */
  error: string | null;
  issues: readonly SaveIssue[];
  onDiscard: () => void;
}) {
  const t = useTranslations('webProfile');
  const common = useTranslations('common');
  return (
    <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 backdrop-blur">
      <span
        role="status"
        className="text-muted-foreground flex min-w-0 flex-1 items-center gap-2 text-sm"
      >
        {dirty ? (
          <>
            <span aria-hidden="true" className="bg-warning size-2 shrink-0 rounded-full" />
            {t('unsaved')}
          </>
        ) : (
          <>
            <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0" />
            {t('allSaved')}
          </>
        )}
      </span>
      {issues.length > 0 ? (
        <SaveIssuesList issues={issues} accountType={accountType} />
      ) : error === null ? null : (
        <p role="alert" className="text-destructive-foreground w-full text-sm sm:order-first">
          {error}
        </p>
      )}
      {dirty ? (
        <Button variant="ghost" className="max-sm:h-11" disabled={pending} onClick={onDiscard}>
          <UndoIcon aria-hidden="true" />
          {t('discard')}
        </Button>
      ) : null}
      <Button type="submit" className="max-sm:h-11" disabled={pending || !dirty}>
        {pending ? common('state.saving') : common('action.save')}
      </Button>
    </div>
  );
}
