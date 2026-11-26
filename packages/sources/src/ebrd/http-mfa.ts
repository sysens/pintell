import { UpstreamHttpError } from '../errors.js';
import type { HttpClient } from '../http/http-client.js';
import type { HttpResponse } from '../http/http-types.js';
import { ebrdMfaForm, hasMfaForm } from './http-login.js';
import type { EbrdOtpProvider } from './otp-mailbox.js';
import { diagnosePage, EceppPageError } from './page-diagnosis.js';

/** What the MFA exchange needs from the session: its HTTP client, redirect follower and clock. */
export interface EbrdMfaContext {
  readonly http: HttpClient;
  follow(page: HttpResponse, signal?: AbortSignal): Promise<HttpResponse>;
  now(): Date;
}

/**
 * CAS emails a token only on demand: a challenge raised while an earlier code
 * is unexpired sends nothing, and a code already spent is refused with HTTP 401.
 * So every attempt asks for a fresh token by email (`_eventId=resend`) first,
 * reads it from the mailbox and submits it; a refusal earns one more such cycle.
 */
export async function completeEbrdMfa(
  context: EbrdMfaContext,
  otp: EbrdOtpProvider | undefined,
  page: HttpResponse,
  signal?: AbortSignal,
): Promise<HttpResponse> {
  if (otp === undefined)
    throw new EceppPageError(
      'login',
      'MFA token required — configure the OTP mailbox (EBRD_OTP_GMAIL_USER, EBRD_OTP_GMAIL_APP_PASSWORD) or disable MFA on the ECEPP account',
      diagnosePage(page),
    );
  let previous: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    page = await resendEbrdMfa(context, page, signal);
    const since = context.now();
    const token = await otp(since, signal, previous ?? undefined);
    // No new email arrived after the resend; submitting the refused code again cannot help.
    if (token === previous) break;
    previous = token;
    const form = ebrdMfaForm(page.text, page.url, token);
    let answered: HttpResponse;
    try {
      answered = await context.follow(
        await context.http.postForm(form.action, form.fields, {
          signal,
          headers: { origin: new URL(form.action).origin, referer: page.url },
        }),
        signal,
      );
    } catch (caught) {
      // A spent token earns a 401 with no page; resume the CAS flow to ask again.
      if (caught instanceof UpstreamHttpError && caught.status === 401 && attempt === 0) {
        page = await context.follow(await context.http.getText(page.url, { signal }), signal);
        if (!hasMfaForm(page.text))
          throw new EceppPageError('login', 'MFA token was not accepted', diagnosePage(page));
        continue;
      }
      throw caught;
    }
    if (!hasMfaForm(answered.text)) return answered;
    page = answered;
  }
  throw new EceppPageError('login', 'MFA token was not accepted', diagnosePage(page));
}

/** Asks CAS to email a new token (`_eventId=resend`) and keeps the new execution state. */
async function resendEbrdMfa(
  context: EbrdMfaContext,
  page: HttpResponse,
  signal?: AbortSignal,
): Promise<HttpResponse> {
  const resend = ebrdMfaForm(page.text, page.url, null);
  const again = await context.follow(
    await context.http.postForm(resend.action, resend.fields, {
      signal,
      headers: { origin: new URL(resend.action).origin, referer: page.url },
    }),
    signal,
  );
  if (!hasMfaForm(again.text))
    throw new EceppPageError(
      'login',
      'MFA resend answered with an unexpected page',
      diagnosePage(again),
    );
  return again;
}
