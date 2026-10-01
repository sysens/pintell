import type { DocumentKind } from '@pintell/contracts';
import { z } from 'zod';

import { type HtmlDocument, attr, textOf } from '../html/dom.js';
import { collapseWhitespace, firstNonBlank } from '../shared/text.js';
import type { SourceAttachment } from '../types.js';
import { type FormEvent, parseSubmitForm } from './tokens.js';

/**
 * One row of any CMS attachment table. The schema doubles as the JSON shape
 * kept in the raw payload, so it holds nothing that changes between two
 * sessions — the signed download post is returned beside it, never inside.
 */
export const csrnAttachmentSchema = z.object({
  /** The attachment region the row sits in (`TorAttachmentRN`, `attachmentBeanRfp`, …). */
  table: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  /** `File` or `Web Page`. */
  dataType: z.string(),
  /** The page a `Web Page` row points at; blank for a file. */
  url: z.string(),
  lastUpdated: z.string(),
});
export type CsrnAttachment = z.infer<typeof csrnAttachmentSchema>;

/** A row plus the post that downloads it, valid only against the page it was read from. */
export interface AttachmentLink {
  readonly attachment: CsrnAttachment;
  readonly download: FormEvent | null;
}

/**
 * `AttachmentTable_ATTACH_/adb/…/CsrnProfilePG.stlProfile.<region>:AkFileName:<n>`.
 * The page also carries an unnumbered `AkFileName_S` template link, which
 * this leaves out.
 */
const FILE_LINK = /^(AttachmentTable_ATTACH_.*\.([A-Za-z]+)):AkFileName:(\d+)$/u;
/** A web page row's link text ends in its URL, cut short: `"ADB Procurement Policy(https://www.adb...)"`. */
const TRUNCATED_URL = /\(https?:\/\/[^)]*\)$/u;
const WEB_PAGE = 'web page';

/** Every attachment row the page lists, in page order. */
export function parseAttachments(page: HtmlDocument): AttachmentLink[] {
  const { $ } = page;
  const links: AttachmentLink[] = [];
  for (const id of page.ids) {
    const found = FILE_LINK.exec(id);
    const node = page.byId(id);
    if (found === null || node === undefined) {
      continue;
    }
    const [, prefix = '', table = '', index = ''] = found;
    const cell = (column: string): string =>
      textOf(
        page.byId(page.ids.find((candidate) => isCell(candidate, prefix, column, index)) ?? ''),
      );
    const dataType = cell('AkDataType');
    const description = cell('AkDocDescription');
    const linkText = firstNonBlank(attr($, node, 'title'), textOf(node));
    const isWebPage = dataType.toLowerCase() === WEB_PAGE;
    const href = attr($, node, 'href') ?? '';
    const title = isWebPage
      ? firstNonBlank(description, linkText.replace(TRUNCATED_URL, ''))
      : firstNonBlank(linkText, description);
    if (title === '') {
      continue;
    }
    links.push({
      attachment: {
        table,
        title: collapseWhitespace(title),
        description,
        category: cell('AkCategoryName'),
        dataType,
        url: isWebPage && /^https?:\/\//u.test(href) ? href : '',
        lastUpdated: cell('LastUpdateDate'),
      },
      download: isWebPage ? null : parseSubmitForm(attr($, node, 'onclick') ?? ''),
    });
  }
  return links;
}

/** `<prefix>:<column>…:<index>` — the category column repeats the region path inside its id. */
function isCell(id: string, prefix: string, column: string, index: string): boolean {
  return id.startsWith(`${prefix}:${column}`) && id.endsWith(`:${index}`) && !id.endsWith('__xc_');
}

const TOR_WORDING = /\b(?:tor|terms of reference)\b/iu;

/**
 * What an attachment is to the tender, from the region the CMS files it
 * under. The profile's own attachment table holds the ToR of an individual
 * assignment ("ToR - National Social Safeguards Specialist") as often as
 * anything else, so there the wording decides between ToR and notice.
 */
export function attachmentKind(attachment: CsrnAttachment): DocumentKind {
  switch (attachment.table) {
    case 'TorAttachmentRN':
      return 'tor';
    case 'EoiAttachmentTable':
      return TOR_WORDING.test(`${attachment.title} ${attachment.description}`) ? 'tor' : 'notice';
    case 'attachmentBeanRfp':
      return attachment.url === '' ? 'rfp_section' : 'reference_link';
    case 'attachmentBeanNarrative':
      return 'rfp_section';
    case 'attachmentBeanProposal':
      return 'proposal_template';
    default:
      return attachment.url === '' ? 'other' : 'reference_link';
  }
}

/** The identity a captured CMS file keeps across sessions: its CSRN and its title. */
export function csrnAttachmentKey(csrnId: string, attachment: CsrnAttachment): string {
  return `adb:csrn:${csrnId}:${attachment.title}`;
}

/** An attachment row as the universal shape: a captured file, or a web page by its URL. */
export function toSourceAttachment(csrnId: string, attachment: CsrnAttachment): SourceAttachment {
  const isPage = attachment.url !== '';
  return {
    title: attachment.title,
    description: attachment.description,
    url: isPage ? attachment.url : null,
    kind: attachmentKind(attachment),
    sourceKey: isPage ? null : csrnAttachmentKey(csrnId, attachment),
    version: attachment.lastUpdated === '' ? null : attachment.lastUpdated,
  };
}
