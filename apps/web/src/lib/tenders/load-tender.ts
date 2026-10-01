import 'server-only';

import { isApiRequestError } from '@pintell/api-client';
import { ensureError, noticeIdSchema, type TenderDetail } from '@pintell/contracts';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { createViewerApi } from '@/lib/api/server';

export interface LoadedTender {
  tender: TenderDetail;
  signedIn: boolean;
}

/**
 * One tender for the detail page and its metadata, fetched once per request:
 * the shared cached preview for anonymous visitors, the member view (never
 * cached) for signed-in ones. Unknown or malformed ids end in the not-found page.
 */
export const loadTender = cache(async (id: string): Promise<LoadedTender> => {
  if (!noticeIdSchema.safeParse(id).success) {
    notFound();
  }
  const { api, signedIn } = await createViewerApi({ tags: [`tender:${id}`] });
  try {
    return { tender: await api.tenders.get(id), signedIn };
  } catch (caught) {
    const failure = ensureError(caught);
    if (isApiRequestError(failure) && failure.code === 'not_found') {
      notFound();
    }
    throw failure;
  }
});
