'use client';

import { ensureError } from '@pintell/contracts';
import { toast } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';

/**
 * Opens a held document in a new tab through a short-lived presigned link
 * (the bytes are member-only, so a plain `href` cannot carry the session).
 *
 * The tab is claimed while the click is still being handled: a `window.open`
 * after an `await` is no longer a user gesture, and pop-up blockers refuse it.
 * The opener is cut before the tab is sent to storage.
 */
export function useOpenDocument(): (documentId: string) => void {
  const api = useApiClient();
  const t = useTranslations('webCompliance.readFrom');
  const describe = useApiErrorMessage();
  return useCallback(
    (documentId: string) => {
      const tab = window.open('', '_blank');
      if (tab === null) {
        // Blocked anyway: say so rather than navigate away from the page.
        toast.error(t('openFailed'));
        return;
      }
      tab.opener = null;
      api.documents
        .fileUrl(documentId)
        .then((file) => {
          if (!tab.closed) {
            tab.location.replace(file.url);
          }
        })
        .catch((error: Error) => {
          tab.close();
          toast.error(t('openFailed'), { description: describe(ensureError(error)) });
        });
    },
    [api, t, describe],
  );
}
