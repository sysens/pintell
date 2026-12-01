import { buffer } from 'node:stream/consumers';

import type { PageBatch, ScanTranscriber, ScanTranscription } from '@pintell/ai/transcription';
import { ensureError, type ScanCheck } from '@pintell/contracts';
import { splitPdfIsolated } from '@pintell/documents/extract';
import { ObjectStore } from '@pintell/documents/storage';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { transcriptionCall, transcriptionTokens } from './call-estimate.js';
import { SCAN_TRANSCRIBER } from './extract-config.js';
import { compareReadings, type QuotePages, quotePages } from './scan-quote-pages.js';
import { ScanStore } from './scan-store.js';
import { usageOf } from './scan-transcription.js';
import type { SpendGate } from './spend-cap.js';
import { UploadQuota } from './upload-quota.js';

/**
 * Who pays for a second reading: an organization's token quota for its own
 * upload, or the public spend ceilings through the hold of the notice pass
 * that read a public scan (its calls are then logged as `public_transcription`).
 */
export type CheckTarget = { readonly documentId: string } & (
  { readonly organizationId: string } | { readonly spend: SpendGate }
);

/** What the second reading says about each quote, and what it cost. */
export interface QuoteChecks {
  /** One verdict per quote, in the order the quotes were given. */
  readonly checks: readonly ScanCheck[];
  /** Pages read a second time. */
  readonly pagesRead: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
}

/** `QuoteChecks` laid back over the rows they were asked for. */
export interface RowChecks extends QuoteChecks {
  /** One entry per row: the verdict of a quote that is shown, undefined for a row that is not. */
  readonly verdicts: readonly (ScanCheck | undefined)[];
}

/**
 * The second reading for extracted rows. Only a quote that passed the
 * exact-match check is read again: the others are withheld whatever a second
 * reading would say. Null when no row is shown or the document is no scan.
 */
export async function checkQuotedRows(
  checker: Pick<ScanQuoteCheck, 'check'>,
  target: CheckTarget,
  rows: readonly { readonly evidenceQuote: string; readonly grounding: string }[],
  signal: AbortSignal,
): Promise<RowChecks | null> {
  const shown = rows.flatMap((row, index) => (row.grounding === 'verified' ? [index] : []));
  if (shown.length === 0) {
    return null;
  }
  const result = await checker.check(
    target,
    shown.map((index) => rows[index]?.evidenceQuote ?? ''),
    signal,
  );
  if (result === null) {
    return null;
  }
  const verdicts: (ScanCheck | undefined)[] = rows.map(() => undefined);
  for (const [place, index] of shown.entries()) {
    verdicts[index] = result.checks[place];
  }
  return { ...result, verdicts };
}

/** How many quotes each verdict was given, for a job's result and a run's stats. */
export function checkSummary(checks: QuoteChecks): {
  readonly pagesRead: number;
  readonly confirmed: number;
  readonly differs: number;
  readonly unchecked: number;
  readonly costUsd: number;
} {
  const count = (verdict: ScanCheck): number =>
    checks.checks.filter((check) => check === verdict).length;
  return {
    pagesRead: checks.pagesRead,
    confirmed: count('confirmed'),
    differs: count('differs'),
    unchecked: count('unchecked'),
    costUsd: checks.costUsd,
  };
}

function unchecked(quotes: readonly string[]): QuoteChecks {
  return {
    checks: quotes.map(() => 'unchecked'),
    pagesRead: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
  };
}

/**
 * The second check of quotes read from a transcribed scan.
 *
 * The exact-match check proves a quote is in the document's text. For a scan
 * that text is the model's transcription, and a transcription can put a
 * plausible word where the page prints another. So the pages the quotes come
 * from are read once more, each alone and knowing nothing of the quotes, and
 * every quote is held against that second reading by the same exact match. A
 * quote that runs over a page break is held against the second readings of
 * both its pages, laid end to end.
 * Two readings made apart rarely misread the same word the same way: a quote
 * both hold is `confirmed`, one only the first holds `differs`.
 *
 * The check is paid model work and is charged like the transcription: to the
 * organization for its upload, against the public ceilings for a public scan
 * (`CheckTarget`). It never fails the reading it follows: without a budget, a
 * model or an answer, the quotes are `unchecked` and are shown as that.
 */
@Injectable()
export class ScanQuoteCheck {
  constructor(
    private readonly scans: ScanStore,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'getObjectStream'>,
    @Inject(SCAN_TRANSCRIBER)
    private readonly transcriber: Pick<ScanTranscriber, 'transcribe'> | null,
    private readonly quota: UploadQuota,
    private readonly clock: Clock,
  ) {}

  /** Null when the document's text is not a transcription: its quotes are the file's own words. */
  async check(
    target: CheckTarget,
    quotes: readonly string[],
    signal: AbortSignal,
  ): Promise<QuoteChecks | null> {
    const scan = await this.scans.transcribed(target.documentId);
    if (scan === null) {
      return null;
    }
    const pages = quotePages(scan.text, scan.transcription.pageSpans ?? [], quotes);
    // Both pages of a quote that runs over a page break, each read once however many quotes share it.
    const wanted = [...new Set(pages.flatMap((held) => held ?? []))].sort((a, b) => a - b);
    if (wanted.length === 0 || this.transcriber === null || scan.storageKey === null) {
      return unchecked(quotes);
    }
    const object = await this.objects.getObjectStream(scan.storageKey);
    if (object === null) {
      return unchecked(quotes);
    }
    const bytes = new Uint8Array(await buffer(object.body));
    const split = await splitPdfIsolated(bytes, { pages: wanted }, { transfer: true });
    if (split.kind === 'failed') {
      return unchecked(quotes);
    }
    // Each page alone: a second reading that shares no context with the first.
    const batches = split.parts.flatMap((part) =>
      part.pageCount === 1 ? [{ firstPage: part.firstPage, pageCount: 1, pdf: part.bytes }] : [],
    );
    if (batches.length === 0) {
      return unchecked(quotes);
    }
    if ('spend' in target) {
      return this.#publicCheck(target.spend, batches, quotes, pages, signal);
    }
    const reservation = await this.quota.reserve(
      target.organizationId,
      transcriptionTokens(batches.map((batch) => batch.pageCount)),
      this.clock.now(),
    );
    if (reservation === null) {
      return unchecked(quotes);
    }
    let second: ScanTranscription;
    try {
      second = await this.transcriber.transcribe(batches, { signal });
    } catch (caught) {
      await this.quota.release(reservation);
      throw ensureError(caught);
    }
    const usage = usageOf(second);
    if (second.calls.length === 0) {
      await this.quota.release(reservation);
    } else {
      await this.quota.settle(reservation, usage.inputTokens, usage.outputTokens);
    }
    return verdicts(second, quotes, pages);
  }

  /**
   * A public scan's pages, held on the pass's own hold, which its run drops
   * when it books its cost; these calls are booked in `ai_calls` as they return.
   */
  async #publicCheck(
    spend: SpendGate,
    batches: readonly PageBatch[],
    quotes: readonly string[],
    pages: readonly (QuotePages | null)[],
    signal: AbortSignal,
  ): Promise<QuoteChecks> {
    if (this.transcriber === null) {
      return unchecked(quotes);
    }
    if ((await spend.cover(batches.map(() => transcriptionCall(1)))) !== null) {
      return unchecked(quotes);
    }
    const second = await this.transcriber.transcribe(batches, {
      signal,
      feature: 'public_transcription',
    });
    return verdicts(second, quotes, pages);
  }
}

/** Each quote held against the second reading of its pages, and what the reading cost. */
function verdicts(
  second: ScanTranscription,
  quotes: readonly string[],
  pages: readonly (QuotePages | null)[],
): QuoteChecks {
  const readings = new Map(second.pages.map((page) => [page.page, page.text]));
  return {
    checks: compareReadings(quotes, pages, readings),
    pagesRead: second.pages.length,
    ...usageOf(second),
  };
}
