import type { ErrorCode, Me } from '@pintell/contracts';

/** Everything `requireMember()` knows about the visitor when it decides. */
export interface MemberAccessInput {
  signedIn: boolean;
  /** The `me` payload, or null when it could not be read. */
  me: Me | null;
  /** The API error code when reading `me` failed. */
  error: ErrorCode | null;
}

/** An organization an operator has not confirmed: still in review, or turned down. */
export type ReviewState = 'pending' | 'rejected';

export type MemberAccess =
  | { kind: 'member'; me: Me }
  | { kind: 'sign-in' }
  | { kind: 'onboarding' }
  | { kind: 'review'; state: ReviewState }
  | { kind: 'error'; code: ErrorCode };

type Route = 'sign-in' | 'onboarding' | ReviewState;

/**
 * API answers that mean "not yet" rather than "broken", and where each one leads.
 *
 * `not_authenticated` for a signed-in visitor is a pending session (a Clerk
 * session task still open): the sign-in page forwards it to that task.
 * `authentication_failed` is deliberately absent. It means the API refused a
 * token Clerk still honours (an origin missing from `CLERK_AUTHORIZED_PARTIES`,
 * a signing key of another instance, clocks apart), and the sign-in page sends
 * a signed-in visitor straight back to the access check, so routing it there
 * is a redirect loop that no sign-in can end. It is surfaced as an error.
 */
const ROUTED_ERRORS: Readonly<Partial<Record<ErrorCode, Route>>> = {
  not_authenticated: 'sign-in',
  organization_required: 'onboarding',
  organization_pending: 'pending',
  organization_rejected: 'rejected',
};

/**
 * Who may open a member page. Anonymous → sign-in; no organization →
 * onboarding; an organization that is pending or rejected → not with it (the
 * access check offers another, confirmed membership or signs the visitor out
 * and says why); a confirmed organization →
 * in. The API is the authority: its error codes route the same way, and any
 * other failure — a session token it refuses included — is surfaced, never
 * treated as "allowed" and never as "signed out".
 */
export function decideMemberAccess(input: MemberAccessInput): MemberAccess {
  if (!input.signedIn) {
    return { kind: 'sign-in' };
  }
  if (input.error !== null) {
    const route = ROUTED_ERRORS[input.error];
    if (route === undefined) {
      return { kind: 'error', code: input.error };
    }
    return route === 'pending' || route === 'rejected'
      ? { kind: 'review', state: route }
      : { kind: route };
  }
  if (input.me === null) {
    return { kind: 'error', code: 'internal_error' };
  }
  const organization = input.me.organization;
  if (organization === null) {
    return { kind: 'onboarding' };
  }
  if (organization.status !== 'confirmed') {
    return { kind: 'review', state: organization.status };
  }
  return { kind: 'member', me: input.me };
}

/** Times `GET /v1/me` is asked again while the API says it is not ready, and the longest wait. */
const ME_RETRIES = 2;
const ME_RETRY_CAP_MS = 2_000;

/**
 * How long to wait before asking `GET /v1/me` again, or null to stop. Only a
 * 503 is retried: the API answers it (with `Retry-After`) while a new account
 * is still being synced from Clerk, and it means "not yet", never "signed out".
 * The waits are capped so the page renders, or shows its error and a retry
 * button, within a few seconds.
 */
export function meRetryDelayMs(
  failure: { status: number; code: ErrorCode; retryAfterSeconds: number | null },
  attempt: number,
): number | null {
  const notReady = failure.status === 503 || failure.code === 'service_unavailable';
  if (!notReady || attempt >= ME_RETRIES) {
    return null;
  }
  return Math.min((failure.retryAfterSeconds ?? 1) * 1000, ME_RETRY_CAP_MS);
}
