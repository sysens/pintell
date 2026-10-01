import 'server-only';

import { isApiRequestError } from '@pintell/api-client';
import { ensureError } from '@pintell/contracts';

import { isAccessCode, type AccessCode } from './errors';

export type GatedRead<T> = { ok: true; data: T } | { ok: false; access: AccessCode };

/**
 * A read the API may refuse to anonymous or unconfirmed visitors. A refusal
 * becomes a value the page renders as a "members only" panel; every other
 * failure propagates to the error boundary.
 */
export async function gated<T>(read: Promise<T>): Promise<GatedRead<T>> {
  try {
    return { ok: true, data: await read };
  } catch (caught) {
    const failure = ensureError(caught);
    if (isApiRequestError(failure) && isAccessCode(failure.code)) {
      return { ok: false, access: failure.code };
    }
    throw failure;
  }
}
