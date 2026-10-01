/**
 * The visitor's answer to "may we count page views", kept in a first-party
 * cookie so the server can render the right state (no banner flash) and the
 * browser can read it before starting analytics.
 */
export const CONSENT_COOKIE = 'pintell_consent';
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export type ConsentDecision = 'granted' | 'denied';
export type ConsentState = ConsentDecision | 'unset';

export function parseConsent(value: string | undefined | null): ConsentState {
  return value === 'granted' || value === 'denied' ? value : 'unset';
}

/**
 * Do Not Track and Global Privacy Control both mean "no": analytics never
 * starts for such a browser, whatever the cookie says.
 */
export function signalsDoNotTrack(headers: { get(name: string): string | null }): boolean {
  return headers.get('dnt') === '1' || headers.get('sec-gpc') === '1';
}

export function consentCookie(decision: ConsentDecision, secure: boolean): string {
  const attributes = [
    `${CONSENT_COOKIE}=${decision}`,
    'Path=/',
    `Max-Age=${String(CONSENT_MAX_AGE_SECONDS)}`,
    'SameSite=Lax',
  ];
  if (secure) {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}
