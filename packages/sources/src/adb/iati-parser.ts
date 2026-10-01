import { type CheerioAPI, load } from 'cheerio';

import { decodeEntities } from '../html/dom.js';
import { sha256Hex } from '../shared/hash.js';
import { collapseWhitespace, firstNonBlank } from '../shared/text.js';
import type { SourceProjectDocument } from '../types.js';

/** One IATI activity of ADB's — one loan, grant or TA financing of a project. */
export interface IatiActivity {
  readonly identifier: string;
  /** ADB's project number the financing belongs to (`59508-001`). */
  readonly projectNumber: string;
  readonly title: string;
  readonly description: string;
  /** ADB's own status word from the activity's contact form link ("Active"), else IATI's. */
  readonly status: string;
  /** IATI activity-date type 1, which ADB fills with the approval date. */
  readonly approvalDate: string | null;
  /** Actual end when there is one, else planned end. */
  readonly closingDate: string | null;
  readonly officerName: string;
  readonly officerEmail: string;
  readonly implementingAgency: string;
  readonly sectorCodes: readonly string[];
  /** Commitments (transaction type 2) in the activity's currency, when that is USD. */
  readonly commitmentUsd: number | null;
  readonly documents: readonly SourceProjectDocument[];
}

/** ADB's reporting prefix, then the project number, then the financing (`-LN6070`). */
const IDENTIFIER = /^XM-DAC-46004-(\d{4,6}-\d{3})\b/u;
const ACTIVITY = /<iati-activity\b[\s\S]*?<\/iati-activity>/gu;
const IDENTIFIER_ELEMENT = /<iati-identifier>\s*([^<]+?)\s*<\/iati-identifier>/u;
/** `…&subject=59508-001 (Approved)&officer= vakasam@adb.org&division=…`. */
const SUBJECT_STATUS = /subject=[^&(]*\(([^)]+)\)/u;
const OFFICER_EMAIL = /officer=\s*([^&\s]+@[^&\s]+)/u;
/** IATI ActivityStatus codelist names. */
const IATI_STATUS: Readonly<Record<string, string>> = {
  '1': 'Pipeline/identification',
  '2': 'Implementation',
  '3': 'Finalisation',
  '4': 'Closed',
  '5': 'Cancelled',
  '6': 'Suspended',
};
/** A "document" link to the project page's own tabs (`/main#project-tenders`), not a file. */
const PROJECT_PAGE_LINK = /\/projects\/[^/]+\/main(?:#|$)/u;

/**
 * The activities of the wanted projects in one IATI file. The file holds a
 * country's whole portfolio (up to ~400 activities, 27 MB), so activities are
 * cut out by their identifier first and only the wanted ones are parsed.
 */
export function iatiActivitiesFor(
  xml: string,
  projectNumbers: ReadonlySet<string>,
): IatiActivity[] {
  const found: IatiActivity[] = [];
  for (const [block] of xml.matchAll(ACTIVITY)) {
    const identifier = IDENTIFIER_ELEMENT.exec(block)?.[1] ?? '';
    const projectNumber = IDENTIFIER.exec(identifier)?.[1];
    if (projectNumber !== undefined && projectNumbers.has(projectNumber)) {
      found.push(parseActivity(load(block, { xml: true }), identifier, projectNumber));
    }
  }
  return found;
}

/**
 * `"Akasam, Vijay Kumar"` → `"Vijay Kumar Akasam"`: the order a notice prints
 * a name in, and the one a comma-separated list of people cannot misread.
 */
export function givenNameFirst(name: string): string {
  const [family, given, ...rest] = name.split(',').map((part) => part.trim());
  if (family === undefined || given === undefined || given === '' || rest.length > 0) {
    return name;
  }
  return `${given} ${family}`;
}

function parseActivity($: CheerioAPI, identifier: string, projectNumber: string): IatiActivity {
  const text = (selector: string): string =>
    collapseWhitespace(decodeEntities($(selector).first().text()));
  const date = (type: string): string | null =>
    $(`activity-date[type="${type}"]`).attr('iso-date') ?? null;
  const website = decodeEntities($('contact-info website').first().text());
  const statusCode = $('activity-status').attr('code') ?? '';
  const commitments = $('transaction')
    .toArray()
    .filter((node) => $(node).find('transaction-type').attr('code') === '2')
    .map((node) => Number($(node).find('value').text()));
  const usd = ($('iati-activity').attr('default-currency') ?? '') === 'USD';
  return {
    identifier,
    projectNumber,
    title: text('title narrative'),
    description: decodeEntities($('description narrative').first().text()).trim(),
    status: firstNonBlank(SUBJECT_STATUS.exec(website)?.[1], IATI_STATUS[statusCode]),
    approvalDate: date('1'),
    closingDate: date('4') ?? date('3'),
    officerName: givenNameFirst(text('contact-info person-name narrative')),
    officerEmail: OFFICER_EMAIL.exec(website)?.[1] ?? '',
    implementingAgency: text('participating-org[role="4"] narrative'),
    sectorCodes: $('sector[vocabulary="1"]')
      .toArray()
      .flatMap((node) => $(node).attr('code') ?? []),
    commitmentUsd:
      usd && commitments.length > 0 && commitments.every(Number.isFinite)
        ? commitments.reduce((sum, value) => sum + value, 0)
        : null,
    documents: $('document-link')
      .toArray()
      .flatMap((node): SourceProjectDocument[] => {
        const link = $(node);
        const url = link.attr('url') ?? '';
        if (!/^https?:\/\//u.test(url) || PROJECT_PAGE_LINK.test(url)) {
          return [];
        }
        return [
          {
            id: `adb-${sha256Hex(url).slice(0, 32)}`,
            title: collapseWhitespace(decodeEntities(link.find('title narrative').first().text())),
            // IATI files a link under codelist categories (`A09`), not a document
            // type a reader knows; ADB's title names the document instead.
            type: '',
            date: link.find('document-date').attr('iso-date') ?? null,
            language: link.find('language').attr('code') ?? '',
            url,
            isFile: (link.attr('format') ?? '').toLowerCase() === 'application/pdf',
          },
        ];
      }),
  };
}
