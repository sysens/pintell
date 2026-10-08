import type { ApplyChannel } from '@pintell/contracts';

import { clipAtWord, collapseWhitespace } from '../shared/text.js';
import type { CsrnRow } from './listing-parser.js';

/** The two pages a vendor can be sent to that a guest client can build a link for. */
export interface PortalLinks {
  /** The CMS listing: where a notice with no project number is sent. */
  readonly portalUrl: string;
  /** ADB's public tender search on www.adb.org (`AdbConfig.tendersUrl`). */
  readonly tendersUrl: string;
}

const PACKAGE_SEPARATOR = ' - ';

/** `"TA E-060044-001 UZB: Project name - [Program] Expert"` → `"[Program] Expert"`, as adb.org's entry names it. */
function packageName(title: string): string {
  const text = collapseWhitespace(title);
  const at = text.lastIndexOf(PACKAGE_SEPARATOR);
  const tail = at < 0 ? '' : text.slice(at + PACKAGE_SEPARATOR.length).trim();
  return clipAtWord(tail === '' ? text : tail, 200);
}

/**
 * The CMS publishes no per-notice link a guest can build (config `listingUrl`):
 * a CSRN's permalink carries a key that is printed only on www.adb.org, behind a
 * browser challenge. What can be built is ADB's tender search narrowed to the
 * project number. It lists that project's notices, each linking to its own CSRN,
 * and `reference` names this one as that list prints it. A notice with no
 * project number goes to the CMS listing instead, whose one search box looks
 * only in the Expertise column, so that text is the reference there; a row
 * without one is found in the list by title.
 */
export function portalChannel(row: CsrnRow, links: PortalLinks): ApplyChannel {
  if (row.projectId === '') {
    return {
      kind: 'portal',
      url: links.portalUrl,
      deepLink: false,
      reference: expertiseText(row.expertise),
    };
  }
  const url = new URL(links.tendersUrl);
  url.searchParams.set('searchstax[query]', row.projectId);
  url.searchParams.set('searchstax[page]', '1');
  return { kind: 'portal', url: url.href, deepLink: false, reference: packageName(row.title) };
}

/** The Expertise column as one clipped line; null when the row has none. */
function expertiseText(expertise: string): string | null {
  const text = collapseWhitespace(expertise);
  return text === '' ? null : clipAtWord(text, 200);
}
