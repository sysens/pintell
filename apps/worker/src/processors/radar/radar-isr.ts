import type { Database } from '@pintell/db';
import type { DocumentFetcher } from '@pintell/documents/fetch';
import { parseIsr } from '@pintell/domain/radar';

import { readIsrDocuments, readStoredIsrs } from './radar-context.js';
import { saveIsr } from './radar-writes.js';

/**
 * Bumped when `parseIsr` reads more or reads differently, so stored reports are read again.
 * 2: the 2010–2015 template ("Implementation Status & Results"), stored as `not_isr` before.
 */
export const ISR_PARSER_VERSION = 2;
/** The latest ISR rates the project; three earlier ones give the team leader's history. */
const ISRS_KEPT = 4;
const RETRY_FAILED_MS = 7 * 86_400_000;

export interface IsrRefresh {
  readonly fetched: number;
  readonly failed: number;
}

/**
 * Reads the project's latest ISRs that are new, failed a week ago or were
 * read by an older parser. The text URLs come from upstream data, so they
 * go through the SSRF-safe fetcher (it follows documents → documents1).
 */
export async function refreshIsrs(
  db: Database,
  fetcher: Pick<DocumentFetcher, 'fetch'>,
  projectId: string,
  options: { readonly force: boolean; readonly now: Date; readonly signal: AbortSignal },
): Promise<IsrRefresh> {
  const [documents, stored] = await Promise.all([
    readIsrDocuments(db, projectId, ISRS_KEPT),
    readStoredIsrs(db, projectId),
  ]);
  let fetched = 0;
  let failed = 0;
  for (const document of documents) {
    const previous = stored.find((row) => row.documentId === document.id);
    const due =
      options.force ||
      previous === undefined ||
      previous.parserVersion < ISR_PARSER_VERSION ||
      (previous.status === 'failed' &&
        options.now.getTime() - previous.fetchedAt.getTime() > RETRY_FAILED_MS);
    if (!due) {
      continue;
    }
    const outcome = await fetcher.fetch(document.textUrl, { signal: options.signal });
    const base = {
      documentId: document.id,
      projectId,
      parserVersion: ISR_PARSER_VERSION,
      fetchedAt: options.now,
    };
    if (outcome.kind !== 'ok') {
      failed += 1;
      await saveIsr(db, {
        ...base,
        status: 'failed',
        report: null,
        error: `${outcome.kind}: ${outcome.detail}`.slice(0, 500),
      });
      continue;
    }
    const report = parseIsr(new TextDecoder('utf-8').decode(outcome.bytes), {
      documentId: document.id,
      url: document.pdfUrl,
    });
    fetched += 1;
    await saveIsr(db, {
      ...base,
      status: report === null ? 'not_isr' : 'parsed',
      report,
      error: null,
    });
  }
  return { fetched, failed };
}
