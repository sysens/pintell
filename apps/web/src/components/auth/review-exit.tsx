'use client';

import { useAuth, useClerk } from '@clerk/nextjs';
import { createApiClient } from '@pintell/api-client';
import { Button, Skeleton } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { clientEnv } from '@/env/client';
import { findConfirmedMembership, type ConfirmedMembership } from '@/lib/auth/confirmed-membership';
import { reportDegradation } from '@/lib/observability';

import { ReviewSignOut } from './review-sign-out';

export interface ReviewExitProps {
  /** The user's other organizations (Clerk memberships besides the active one). */
  alternatives: readonly string[];
  /** The sign-in page that says why, when the session has to end. */
  signInUrl: string;
  /** Where to go once another organization is active: the access check again. */
  continueUrl: string;
}

/**
 * The way out of an unconfirmed organization. A user who also belongs to a
 * confirmed one (a company member who registered as an expert, or who picked
 * the pending account in the header) is offered that one instead of being
 * signed out; everyone else is signed out as before.
 */
export function ReviewExit({ alternatives, signInUrl, continueUrl }: ReviewExitProps) {
  const t = useTranslations('webAuth.review');
  const locale = useLocale();
  const { getToken } = useAuth({ treatPendingAsSignedOut: false });
  const { setActive } = useClerk();
  // undefined while the memberships are being checked.
  const [found, setFound] = useState<ConfirmedMembership | null | undefined>(
    alternatives.length === 0 ? null : undefined,
  );
  const [switching, setSwitching] = useState(false);
  const [switchFailed, setSwitchFailed] = useState(false);

  useEffect(() => {
    if (alternatives.length === 0) {
      return;
    }
    let active = true;
    // A token per organization, minted without changing the session's active one.
    const readMe = (organizationId: string) =>
      createApiClient({
        baseUrl: clientEnv.NEXT_PUBLIC_API_URL,
        locale,
        getToken: () => getToken({ organizationId }),
      }).organization.me();
    void findConfirmedMembership(alternatives, readMe, (error) => {
      reportDegradation('access-check.membership', error);
    }).then((membership) => {
      if (active) {
        setFound(membership);
      }
    });
    return () => {
      active = false;
    };
  }, [alternatives, getToken, locale]);

  if (found === null) {
    return <ReviewSignOut redirectUrl={signInUrl} />;
  }
  if (found === undefined) {
    return (
      <div className="flex w-full max-w-md flex-col gap-3" aria-busy="true">
        <p role="status" className="text-muted-foreground text-sm">
          {t('checkingOther')}
        </p>
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  const switchTo = (membership: ConfirmedMembership): void => {
    setSwitching(true);
    setSwitchFailed(false);
    // Clerk navigates before it switches, so the next page renders for the
    // confirmed organization and this one never sees the change.
    setActive({ organization: membership.organizationId, redirectUrl: continueUrl }).catch(() => {
      setSwitching(false);
      setSwitchFailed(true);
    });
  };
  return (
    <div className="flex w-full max-w-md flex-col items-start gap-3">
      <p className="text-sm">{t('otherConfirmed', { name: found.name })}</p>
      {switchFailed ? (
        <p role="alert" className="text-destructive-foreground text-sm">
          {t('switchFailed', { name: found.name })}
        </p>
      ) : null}
      <Button
        disabled={switching}
        onClick={() => {
          switchTo(found);
        }}
      >
        {t('continueWith', { name: found.name })}
      </Button>
    </div>
  );
}
