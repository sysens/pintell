'use client';

import { useClerk } from '@clerk/nextjs';
import { Button, Skeleton } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

/**
 * Ends the session of a member whose organization is not confirmed and moves
 * on to the sign-in page, which says why. Runs once on mount; if Clerk cannot
 * sign out (network), the visitor can retry instead of staying signed in.
 */
export function ReviewSignOut({ redirectUrl }: { redirectUrl: string }) {
  const t = useTranslations('webAuth.review');
  const actions = useTranslations('common.action');
  const { signOut } = useClerk();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    signOut({ redirectUrl }).catch(() => {
      setFailed(true);
    });
  }, [signOut, redirectUrl]);

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-destructive-foreground text-sm">{t('signOutFailed')}</p>
        <Button
          variant="outline"
          onClick={() => {
            setFailed(false);
            signOut({ redirectUrl }).catch(() => {
              setFailed(true);
            });
          }}
        >
          {actions('retry')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex w-full max-w-md flex-col gap-3" aria-busy="true">
      <p role="status" className="text-muted-foreground text-sm">
        {t('signingOut')}
      </p>
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
