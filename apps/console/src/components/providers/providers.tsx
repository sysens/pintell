'use client';

import { useAuth } from '@clerk/nextjs';
import { Toaster, TooltipProvider } from '@pintell/ui';
import { ThemeProvider, useTheme } from 'next-themes';
import type { ReactNode } from 'react';

import { createQueryClient } from './query-client';
import { cacheOwner, QueryScope } from './query-scope';

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position="bottom-right"
      closeButton
      duration={6000}
    />
  );
}

/**
 * Client-side providers: theme (class on <html>), tooltips, toasts and TanStack Query,
 * whose cache belongs to the signed-in operator (a new one remounts the screen below).
 */
export function Providers({ nonce, children }: { nonce: string | undefined; children: ReactNode }) {
  const { userId } = useAuth();
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
    >
      <TooltipProvider delayDuration={300}>
        <QueryScope owner={cacheOwner(userId)} createClient={createQueryClient}>
          {children}
        </QueryScope>
      </TooltipProvider>
      <ThemedToaster />
    </ThemeProvider>
  );
}
