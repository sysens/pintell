import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

import { UpstreamParseError, isUpstreamFailure } from '../errors.js';
import { attr } from '../html/dom.js';
import type { CapturedFileStore, SourceAttachment } from '../types.js';
import {
  type AttachmentLink,
  type CsrnAttachment,
  csrnAttachmentSchema,
  parseAttachments,
  toSourceAttachment,
} from './attachments-parser.js';
import { type CsrnCost, csrnCostSchema, parseCsrnCost } from './cost-parser.js';
import { type CsrnDataSheet, csrnDataSheetSchema, parseCsrnDataSheet } from './datasheet-parser.js';
import { csrnDetailSchema, parseCsrnDetail } from './detail-parser.js';
import {
  type CsrnEvaluation,
  csrnEvaluationSchema,
  parseCsrnEvaluation,
} from './evaluation-parser.js';
import type { CsrnRow } from './listing-parser.js';
import type { AdbPageState, CmsSession } from './session.js';
import { parseUixEvent, viewCsrnEvent } from './tokens.js';
import { type CsrnTor, csrnTorSchema, parseCsrnTor } from './tor-parser.js';

/** The session operations a CSRN read makes: postbacks and downloads against a page. */
export type CmsPostbacks = Pick<CmsSession, 'post' | 'download'>;

/**
 * Everything one CSRN's tabs state. Holds nothing session-bound, so it hashes
 * stably; the schema doubles as the raw-payload shape. `attachments` is every
 * attachment row across the tabs, once each, in the order first seen.
 */
export const csrnRecordSchema = z.object({
  profile: csrnDetailSchema,
  tor: csrnTorSchema.nullable(),
  cost: csrnCostSchema.nullable(),
  dataSheet: csrnDataSheetSchema.nullable(),
  evaluation: csrnEvaluationSchema.nullable(),
  attachments: z.array(csrnAttachmentSchema),
});
export type CsrnRecord = z.infer<typeof csrnRecordSchema>;

/** What happened to the files a read offered. */
export interface CapturedFiles {
  captured: number;
  unchanged: number;
  readonly failures: string[];
}

export interface CsrnRead {
  readonly record: CsrnRecord;
  readonly files: CapturedFiles;
}

export interface CsrnReadOptions {
  readonly noticeId: string;
  /** Where downloaded files go; null reads the tabs and downloads nothing. */
  readonly files: CapturedFileStore | null;
  readonly signal?: AbortSignal;
}

/** The tabs a profile may offer beyond itself: three on every CSRN, six on a request for proposals. */
const TAB_LINKS = [
  'lnk_tor',
  'lnk_cost',
  'lnk_datasheet',
  'lnk_evalcriteria',
  'lnk_attachments',
] as const;

/**
 * Reads one CSRN in the session its listing page belongs to: the profile,
 * then every tab it offers in turn, downloading each tab's files before
 * moving on — a download is posted against the page that listed it, since
 * its document ids are encrypted for that page's session.
 *
 * A tab that fails to load fails the read (the notice is retried whole on the
 * next run rather than stored half-read); a file that fails to download is
 * recorded and skipped, and is offered again on the next read.
 */
export async function readCsrn(
  session: CmsPostbacks,
  listing: AdbPageState,
  row: CsrnRow,
  options: CsrnReadOptions,
): Promise<CsrnRead> {
  const { signal } = options;
  const profilePage = await session.post(listing, viewCsrnEvent(row.tokens), [], signal);
  const profile = parseCsrnDetail(profilePage.document);
  if (profile === null) {
    throw notAProfile(row, profilePage);
  }
  const collector = new AttachmentCollector(session, row.csrnId, options);
  await collector.take(profilePage);
  let tor: CsrnTor | null = null;
  let cost: CsrnCost | null = null;
  let dataSheet: CsrnDataSheet | null = null;
  let evaluation: CsrnEvaluation | null = null;
  let state = profilePage;
  for (const link of TAB_LINKS) {
    const event = parseUixEvent(attr(state.document.$, state.document.byId(link), 'onclick') ?? '');
    if (event === null) {
      continue;
    }
    state = await session.post(state, event, [], signal);
    // Every tab repeats the tab strip; a page without it is not this CSRN any more.
    if (state.document.byId('lnk_profile') === undefined) {
      throw notAProfile(row, state);
    }
    const page = state.document;
    switch (link) {
      case 'lnk_tor':
        tor = parseCsrnTor(page);
        break;
      case 'lnk_cost':
        cost = parseCsrnCost(page);
        break;
      case 'lnk_datasheet':
        dataSheet = parseCsrnDataSheet(page);
        break;
      case 'lnk_evalcriteria':
        evaluation = parseCsrnEvaluation(page);
        break;
      case 'lnk_attachments':
        break;
    }
    await collector.take(state);
  }
  return {
    record: { profile, tor, cost, dataSheet, evaluation, attachments: collector.attachments },
    files: collector.files,
  };
}

/** An expired state answers with the search page and status 200: never mapped as a notice. */
function notAProfile(row: CsrnRow, state: AdbPageState): UpstreamParseError {
  return new UpstreamParseError(
    'adb',
    `CSRN ${row.csrnId}`,
    'response is not a profile page',
    state.url,
  );
}

/** Gathers each tab's attachment rows once, downloading the files whose version moved. */
class AttachmentCollector {
  readonly attachments: CsrnAttachment[] = [];
  readonly files: CapturedFiles = { captured: 0, unchanged: 0, failures: [] };
  private readonly seen = new Set<string>();
  private stored: ReadonlyMap<string, string | null> | null = null;

  constructor(
    private readonly session: CmsPostbacks,
    private readonly csrnId: string,
    private readonly options: CsrnReadOptions,
  ) {}

  async take(state: AdbPageState): Promise<void> {
    for (const link of parseAttachments(state.document)) {
      const attachment = toSourceAttachment(this.csrnId, link.attachment);
      const key = attachment.sourceKey ?? attachment.url ?? attachment.title;
      if (this.seen.has(key)) {
        continue;
      }
      this.seen.add(key);
      this.attachments.push(link.attachment);
      await this.capture(state, link, attachment);
    }
  }

  private async capture(
    state: AdbPageState,
    link: AttachmentLink,
    attachment: SourceAttachment,
  ): Promise<void> {
    const store = this.options.files;
    const { sourceKey } = attachment;
    if (store === null || link.download === null || sourceKey === null) {
      return;
    }
    this.stored ??= await store.versions(this.options.noticeId);
    if (this.stored.has(sourceKey) && this.stored.get(sourceKey) === attachment.version) {
      this.files.unchanged += 1;
      return;
    }
    try {
      const file = await this.session.download(state, link.download, this.options.signal);
      await store.save({
        noticeId: this.options.noticeId,
        attachment: { ...attachment, sourceKey },
        bytes: file.bytes,
        contentType: file.contentType,
        filename: file.filename,
      });
      this.files.captured += 1;
    } catch (caught) {
      const error = ensureError(caught);
      // Only an upstream failure is the source's to skip; a storage failure is the host's.
      if (!isUpstreamFailure(error)) {
        throw error;
      }
      this.files.failures.push(`${attachment.title}: ${error.message}`);
    }
  }
}
