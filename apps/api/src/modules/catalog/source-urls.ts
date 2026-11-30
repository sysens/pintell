import { isManualNoticeId, type NoticeSource } from '@pintell/contracts';
import { notices } from '@pintell/db/schema';
import { type SQL, sql } from 'drizzle-orm';

import { httpUrlOrNull } from './wire.js';

/*
 * Public pages of the mirrored publishers. The feed names a notice's own page
 * (`notices.source_url`, since 2026-11-29) and that comes first. Without one, the
 * page a reader is sent to is rebuilt from the id with the same templates the
 * adapters use (packages/sources: `DEFAULT_WORLDBANK_CONFIG`, ADB `listingUrl`,
 * EBRD `noticeUrlTemplate`); the API does not depend on the sources package.
 */
const WORLD_BANK_NOTICE =
  'https://projects.worldbank.org/en/projects-operations/procurement-detail/';
const ADB_LISTING = 'https://selfservice.adb.org/OA_HTML/adb/xxcrs/jsp/Csrn.jsp';
const EBRD_NOTICE = 'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=';
const AIIB_LISTING = 'https://www.aiib.org/en/opportunities/business/project-procurement/list.html';
const EBRD_PREFIX = 'EBRD-';
/** ebrd.com notices that ECEPP does not list (`EBRD-COM-<code>`): their own page is the stored one. */
const EBRD_COM_PREFIX = 'EBRD-COM-';
const EBRD_COM_LISTING =
  'https://www.ebrd.com/home/work-with-us/project-procurement/procurement-notices.html';

/*
 * The mirror-only sources (IFI Aggregator, DevAid build): the page each notice
 * id is built from, the same templates its collectors read (DevAid
 * `pipeline/sources`). IsDB's page path is not in the id, so an IsDB notice
 * sends a reader to the tender listing, as ADB and AIIB do; IDB publishes no
 * notice page at all (its notice is the document the notice lists).
 */
const MIRRORED_NOTICE_PAGES = {
  ungm: { prefix: 'UNGM-', page: 'https://www.ungm.org/Public/Notice/' },
  afdb: { prefix: 'AFDB-', page: 'https://www.afdb.org/en/documents/' },
  ec: {
    prefix: 'EC-',
    page: 'https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/',
  },
  ted: { prefix: 'TED-', page: 'https://ted.europa.eu/en/notice/-/detail/' },
  grantsgov: { prefix: 'GGOV-', page: 'https://www.grants.gov/search-results-detail/' },
} as const;
const ISDB_LISTING = 'https://www.isdb.org/project-procurement/tenders';

/** The page of a mirrored notice whose id carries the source's own key; null for any other id. */
function mirroredNoticePage(
  source: keyof typeof MIRRORED_NOTICE_PAGES,
  noticeId: string,
): string | null {
  const { prefix, page } = MIRRORED_NOTICE_PAGES[source];
  const key = noticeId.startsWith(prefix) ? noticeId.slice(prefix.length) : '';
  return key === '' ? null : `${page}${encodeURIComponent(key)}`;
}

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
 *
 * The page the feed names for the notice (`storedSourceUrl`: an ADB IFB's PDF,
 * a CSRN permalink, an ebrd.com notice) wins over all of this.
 */
export function noticeSourceUrl(
  source: NoticeSource,
  noticeId: string,
  contactWebUrl: string | null,
  storedSourceUrl: string | null = null,
): string | null {
  const stored = httpUrlOrNull(storedSourceUrl);
  if (stored !== null) {
    return stored;
  }
  if (isManualNoticeId(noticeId)) {
    return httpUrlOrNull(contactWebUrl);
  }
  switch (source) {
    case 'worldbank':
      return `${WORLD_BANK_NOTICE}${encodeURIComponent(noticeId)}`;
    case 'adb':
      return httpUrlOrNull(contactWebUrl) ?? ADB_LISTING;
    case 'ebrd': {
      if (noticeId.startsWith(EBRD_COM_PREFIX)) {
        return EBRD_COM_LISTING;
      }
      const displayId = noticeId.startsWith(EBRD_PREFIX)
        ? noticeId.slice(EBRD_PREFIX.length)
        : noticeId;
      return `${EBRD_NOTICE}${encodeURIComponent(displayId)}`;
    }
    case 'aiib':
      return httpUrlOrNull(contactWebUrl) ?? AIIB_LISTING;
    case 'ungm':
    case 'afdb':
    case 'ec':
    case 'ted':
    case 'grantsgov':
      return mirroredNoticePage(source, noticeId);
    case 'isdb':
      return ISDB_LISTING;
    case 'iadb':
      return null;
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
