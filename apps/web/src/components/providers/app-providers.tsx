'use client';

import { Toaster, TooltipProvider } from '@pintell/ui';
import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';

import type { ConsentState } from '@/lib/analytics/consent';

import { AnalyticsProvider } from './analytics-provider';
import { ConsentProvider } from './consent-provider';
import { QueryProvider } from './query-provider';

export interface AppProvidersProps {
  /** CSP nonce for the theme script next-themes inlines before first paint. */
  nonce: string | undefined;
  analyticsAvailable: boolean;
  doNotTrack: boolean;
  consent: ConsentState;
  children: ReactNode;
}

/** Client-side context for every page: theme, data fetching, consent, analytics, toasts. */
export function AppProviders({
  nonce,
  analyticsAvailable,
  doNotTrack,
  consent,
  children,
}: AppProvidersProps) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      <ConsentProvider
        available={analyticsAvailable}
        doNotTrack={doNotTrack}
        initialState={consent}
      >
        <TooltipProvider delayDuration={300}>
          {/* Innermost: a change of user or organization remounts the page below it,
              while consent, analytics and toasts carry on. */}
          <QueryProvider>{children}</QueryProvider>
        </TooltipProvider>
        <AnalyticsProvider />
        <Toaster position="bottom-right" />
      </ConsentProvider>
    </ThemeProvider>
  );
}
