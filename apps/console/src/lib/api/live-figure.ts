import 'server-only';

import { ensureError } from '@pintell/contracts';
import * as Sentry from '@sentry/nextjs';

import { getServerApi } from './server';

/** The sign-in page waits this long for the figure before rendering without it. */
const FIGURE_TIMEOUT_MS = 2000;

/**
 * Open tenders for the sign-in panel, read from the public statistics. The figure is
 * context, not content: when the API cannot give it in time the panel shows none, and
 * the failure is reported to Sentry rather than hidden.
 */
export async function loadOpenTenderCount(): Promise<number | null> {
  try {
    const api = await getServerApi();
    const stats = await api.tenders.stats({ signal: AbortSignal.timeout(FIGURE_TIMEOUT_MS) });
    return stats.openNotices;
  } catch (error) {
    Sentry.captureException(ensureError(error));
    return null;
  }
}
