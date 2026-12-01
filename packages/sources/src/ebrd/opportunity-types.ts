import { z } from 'zod';

import type { EceppPageOutline } from './opportunity-outline.js';
import type { EbrdOtpProvider } from './otp-mailbox.js';
import type { EceppPageDiagnosis } from './page-diagnosis.js';

export const ebrdCredentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export type EbrdCredentials = z.infer<typeof ebrdCredentialsSchema>;

export interface EbrdOpportunity {
  readonly displayNoticeId: string;
  readonly eceppId: string;
  readonly exerciseName: string;
  readonly url: string;
  readonly stage: 'opportunity-opened';
}

/**
 * A session the portal stopped honouring. `relogin`: a request came back as
 * another page, a fresh sign-in resumed it. `dropped`: even that failed, so
 * the session was discarded and the next request starts a new one.
 */
export interface EbrdSessionEvent {
  readonly kind: 'relogin' | 'dropped';
  /** `responses`: the Response Manager; `exercise`: an accessed exercise's pages. */
  readonly request: 'listing' | 'notice' | 'download' | 'login' | 'responses' | 'exercise';
  readonly page: EceppPageDiagnosis;
}

/** Where Access Opportunity leads, page by page, as outlines. Nothing is submitted. */
export interface EbrdOpportunityOutline {
  readonly displayNoticeId: string;
  readonly exerciseName: string;
  readonly pages: readonly EceppPageOutline[];
}

export interface EbrdOpportunityOptions {
  readonly credentials?: EbrdCredentials;
  /** Reads the MFA token from the account's email; without it an MFA challenge fails the login. */
  readonly otp?: EbrdOtpProvider;
  readonly timeoutMs?: number;
  readonly requestGapMs?: number;
  readonly onLogin?: (phase: 'portal' | 'opportunity') => void;
  readonly onSession?: (event: EbrdSessionEvent) => void;
}
