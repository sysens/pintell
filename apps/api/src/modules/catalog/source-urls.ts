import { isManualNoticeId, type NoticeSource } from '@pintell/contracts';
import { notices } from '@pintell/db/schema';
import { type SQL, sql } from 'drizzle-orm';

import { httpUrlOrNull } from './wire.js';

/*
 * Public pages of the mirrored publishers. The notices table keeps no source
 * URL, so the page a reader is sent to is rebuilt from the id with the same
 * templates the adapters use (packages/sources: `DEFAULT_WORLDBANK_CONFIG`,
 * ADB `listingUrl`, EBRD `noticeUrlTemplate`); the API does not depend on the
 * sources package. A stored column would remove this duplication.
 */
const WORLD_BANK_NOTICE =
  'https://projects.worldbank.org/en/projects-operations/procurement-detail/';
const ADB_LISTING = 'https://selfservice.adb.org/OA_HTML/adb/xxcrs/jsp/Csrn.jsp';
const EBRD_NOTICE = 'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=';
const AIIB_LISTING = 'https://www.aiib.org/en/opportunities/business/project-procurement/list.html';
const EBRD_PREFIX = 'EBRD-';

/**
 * Where a reader checks a notice at its source. ADB publishes no permalink
 * per notice; its project page is the stable, shareable URL, and the listing
 * when there is none. The ADB mapper stores that page as the contact web
 * address (`notices.contact_web_url`), the typed copy of the listing row's
 * `project_url` also archived in `raw_payload`; the column is the one to read.
 *
 * A notice an operator entered without a bank's number (a `MAN-` id), or for
 * a funder we do not sync, has no page to rebuild: the web address the
 * operator gave is the one to check, and null when they gave none.
 */
export function noticeSourceUrl(
  source: NoticeSource,
  noticeId: string,
  contactWebUrl: string | null,
): string | null {
  if (isManualNoticeId(noticeId)) {
    return httpUrlOrNull(contactWebUrl);
  }
  switch (source) {
    case 'worldbank':
      return `${WORLD_BANK_NOTICE}${encodeURIComponent(noticeId)}`;
    case 'adb':
      return httpUrlOrNull(contactWebUrl) ?? ADB_LISTING;
    case 'ebrd': {
      const displayId = noticeId.startsWith(EBRD_PREFIX)
        ? noticeId.slice(EBRD_PREFIX.length)
        : noticeId;
      return `${EBRD_NOTICE}${encodeURIComponent(displayId)}`;
    }
    case 'aiib':
      return httpUrlOrNull(contactWebUrl) ?? AIIB_LISTING;
    case 'other':
      return httpUrlOrNull(contactWebUrl);
  }
}

/**
 * The stored web address `noticeSourceUrl` reads (an ADB project or AIIB
 * document page, a manual notice's own page), selected beside a notice; null
 * for the banks whose pages are addressed by id.
 */
export function adbProjectUrlColumn(): SQL<string | null> {
  return sql<
    string | null
  >`case when ${notices.source} in ('adb', 'aiib', 'other') or ${notices.provenance} = 'manual' then ${notices.contactWebUrl} end`;
}
