'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { consentCookie, type ConsentDecision, type ConsentState } from '@/lib/analytics/consent';

interface ConsentContextValue {
  /** Whether this deployment collects statistics at all (a PostHog key is set). */
  available: boolean;
  /** The browser sent Do Not Track or Global Privacy Control. */
  doNotTrack: boolean;
  state: ConsentState;
  decide: (decision: ConsentDecision) => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function useConsent(): ConsentContextValue {
  const value = useContext(ConsentContext);
  if (value === null) {
    throw new Error('useConsent must be used inside <ConsentProvider>');
  }
  return value;
}

export interface ConsentProviderProps {
  available: boolean;
  doNotTrack: boolean;
  /** Read from the cookie on the server, so the first render already knows it. */
  initialState: ConsentState;
  children: ReactNode;
}

export function ConsentProvider({
  available,
  doNotTrack,
  initialState,
  children,
}: ConsentProviderProps) {
  const [state, setState] = useState<ConsentState>(initialState);
  const decide = useCallback((decision: ConsentDecision) => {
    document.cookie = consentCookie(decision, window.location.protocol === 'https:');
    setState(decision);
  }, []);
  const value = useMemo(
    () => ({ available, doNotTrack, state, decide }),
    [available, doNotTrack, state, decide],
  );
  return <ConsentContext value={value}>{children}</ConsentContext>;
}
