import { ClerkProvider } from '@clerk/nextjs';
import type { Locale } from '@pintell/i18n';
import { clerkLocalization } from '@pintell/i18n/clerk';
import type { ReactNode } from 'react';

import { withLocale } from '@/i18n/locale-path';
import { clerkAppearance } from '@/lib/clerk/appearance';
import { routes } from '@/lib/routes';

/**
 * Clerk for one language. `dynamic` renders the session on the server, so the
 * header shows the right account controls in the first HTML (no flash of
 * "Sign in" for a signed-in visitor) and Clerk's scripts get the CSP nonce.
 * Sessions that still owe an organization are sent to onboarding.
 */
export function AuthProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <ClerkProvider
      dynamic
      localization={clerkLocalization(locale)}
      appearance={clerkAppearance}
      signInUrl={withLocale(routes.signIn, locale)}
      signUpUrl={withLocale(routes.signUp, locale)}
      signInFallbackRedirectUrl={withLocale(routes.tenders, locale)}
      signUpFallbackRedirectUrl={withLocale(routes.onboarding, locale)}
      afterSignOutUrl={withLocale(routes.home, locale)}
      taskUrls={{ 'choose-organization': withLocale(routes.onboarding, locale) }}
      telemetry={false}
    >
      {children}
    </ClerkProvider>
  );
}
