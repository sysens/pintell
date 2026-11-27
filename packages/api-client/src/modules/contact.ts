import { API_ROUTES, type contactRequestBodySchema } from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf } from '../types.js';

export type ContactRequestInput = BodyOf<typeof contactRequestBodySchema>;

/** The public contact form: needs no session, and is rate limited per address. */
export function contactApi(t: Transport) {
  return {
    /** Resolves once the message is queued for delivery; rejects with `throttled` past the limit. */
    send: (body: ContactRequestInput, options?: CallOptions): Promise<void> =>
      t.empty({
        method: 'POST',
        path: API_ROUTES.contactRequests,
        body,
        signal: options?.signal,
      }),
  };
}
