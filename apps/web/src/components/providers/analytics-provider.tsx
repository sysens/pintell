'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import type { PostHog } from 'posthog-js';
import { Suspense, useEffect, useState } from 'react';

import { clientEnv } from '@/env/client';

import { useConsent } from './consent-provider';

/**
 * Starts PostHog only when a key is configured, the visitor allowed statistics
 * and the browser does not ask not to be tracked. The library is loaded on
 * demand, so visitors who never consent never download it. Page views are
 * sent by hand on every route change (automatic capture misses client-side
 * navigations); autocapture and session recording stay off.
 */
export function AnalyticsProvider() {
  const { available, doNotTrack, state } = useConsent();
  const [client, setClient] = useState<PostHog | null>(null);
  const allowed = available && !doNotTrack && state === 'granted';
  const key = clientEnv.NEXT_PUBLIC_POSTHOG_KEY;

  useEffect(() => {
    if (!allowed || key === undefined) {
      client?.opt_out_capturing();
      return;
    }
    if (client !== null) {
      client.opt_in_capturing();
      return;
    }
    let cancelled = false;
    void import('posthog-js').then(({ default: posthog }) => {
      if (cancelled) {
        return;
      }
      posthog.init(key, {
        api_host: clientEnv.NEXT_PUBLIC_POSTHOG_HOST,
        capture_pageview: false,
        capture_pageleave: true,
        autocapture: false,
        disable_session_recording: true,
        disable_surveys: true,
        respect_dnt: true,
        person_profiles: 'identified_only',
        persistence: 'localStorage+cookie',
      });
      setClient(posthog);
    });
    return () => {
      cancelled = true;
    };
  }, [allowed, client, key]);

  if (client === null || !allowed) {
    return null;
  }
  return (
    <Suspense fallback={null}>
      <PageviewTracker client={client} />
    </Suspense>
  );
}

function PageviewTracker({ client }: { client: PostHog }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  useEffect(() => {
    client.capture('$pageview', { $current_url: window.location.href });
  }, [client, pathname, search]);
  return null;
}
