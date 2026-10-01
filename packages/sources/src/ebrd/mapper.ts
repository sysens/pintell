import { bankNoticeId, bankNumberOfNoticeId, type TenderCategory } from '@pintell/contracts';

import { isoDate, parseDaySlashDate } from '../shared/dates.js';
import { contentHash, listingHash } from '../shared/hash.js';
import { PLAIN_OPPORTUNITY } from '../shared/opportunity.js';
import {
  NOTICE_FIELD_LIMITS as LIMITS,
  firstNonBlank,
  linesToHtml,
  truncate,
} from '../shared/text.js';
import type { CategoryHint, CountryContext, SourceNotice } from '../types.js';
import { EBRD_DEADLINE_ZONE } from './config.js';
import type { EbrdDetail } from './detail-parser.js';
import { type EbrdRow, ebrdListingValues } from './listing-parser.js';

const LANGUAGE = 'English';
/** Only open-state rows are mirrored (the walk filters them), so a stored row is live. */
const NOTICE_STATUS = 'Active';
const INVITATION = 'Invitation for Bids';
const EXPRESSION_OF_INTEREST = 'Request for Expression of Interest';

/**
 * ECEPP notice type → the shared opportunity wording. A live opportunity takes
 * the shared wording, which puts it into the actionable feed with nothing
 * downstream aware of a third source; any other type keeps its own label and
 * so never reaches the feed, which is right for a general notice or an award.
 */
const OPPORTUNITY_BY_TYPE: Readonly<Record<string, string>> = {
  'invitation for tenders single': INVITATION,
  'invitation for tenders two stage': INVITATION,
  'invitation for prequalification': INVITATION,
  'request for proposals': INVITATION,
  'invitation for expression interest': EXPRESSION_OF_INTEREST,
  'shortlist notice': EXPRESSION_OF_INTEREST,
};

/** "Type of Procurement" → our direction: ECEPP states it, so no classifier has to guess. */
const CATEGORY_BY_TYPE: Readonly<Record<string, TenderCategory>> = {
  goods: 'supply',
  works: 'construction',
  consultancy: 'consulting',
  'supply and install': 'supply',
};

/**
 * A regional programme prints "Country: Regional". Kept out of the country
 * column, like ADB's, so the notice is not filed under a member it does not name.
 */
const REGIONAL = 'regional';

/**
 * The primary key an EBRD notice takes, by the contracts' rule
 * (`bankNoticeId`): a notice an operator enters by its ECEPP notice id is the
 * row this sync updates.
 */
export function ebrdNoticeId(displayId: string): string {
  return bankNoticeId('ebrd', displayId);
}

/** The `displayNoticeId` back out of the primary key. */
export function ebrdDisplayId(noticeId: string): string {
  return bankNumberOfNoticeId('ebrd', noticeId) ?? noticeId;
}

/**
 * The listing's `YYYYMMDDHHMM` closing key → calendar date and `HH:MM`, UK
 * time. A midnight key (`…0000`) means "no clock stated": ECEPP writes it for a
 * notice with a date but no time.
 */
export function parseClosingSort(key: string): {
  readonly date: string | null;
  readonly clock: string;
} {
  const digits = key.replace(/\D/gu, '');
  if (digits.length < 8) {
    return { date: null, clock: '' };
  }
  const date = isoDate(
    Number(digits.slice(0, 4)),
    Number(digits.slice(4, 6)),
    Number(digits.slice(6, 8)),
  );
  if (date === null) {
    return { date: null, clock: '' };
  }
  const hours = Number(digits.slice(8, 10));
  const minutes = Number(digits.slice(10, 12));
  const hasClock =
    digits.length >= 12 && digits.slice(8, 12) !== '0000' && hours < 24 && minutes < 60;
  return { date, clock: hasClock ? `${digits.slice(8, 10)}:${digits.slice(10, 12)}` : '' };
}

/** The detail's country, else the title's prefix — every ECEPP title reads "Country: subject". */
function countryOf(row: EbrdRow, detail: EbrdDetail, context: CountryContext): string {
  const stated = firstNonBlank(detail.country, row.title.split(':', 1)[0]);
  if (stated === '' || stated.toLowerCase() === REGIONAL) {
    return '';
  }
  return context.canonicalCountry(stated);
}

function categoryHint(detail: EbrdDetail): CategoryHint | null {
  const stated = detail.typeOfProcurement.trim();
  const category = CATEGORY_BY_TYPE[stated.toLowerCase()];
  return category === undefined
    ? null
    : { category, rationale: `ECEPP 'Type of Procurement' = '${stated}'` };
}

/** Labelled lines rather than the page's layout order: what search and models read best. */
export function composeEbrdBody(row: EbrdRow, detail: EbrdDetail): string {
  const lines = [firstNonBlank(detail.exerciseName, row.title)];
  const add = (label: string, value: string): void => {
    if (value.trim() !== '') {
      lines.push(`${label}: ${value.trim()}`);
    }
  };
  add('Description', detail.description);
  add('Country', detail.country);
  add('Type of procurement', detail.typeOfProcurement);
  add('Procurement method', detail.method);
  add('Business sector', detail.sector);
  add('Notice type', firstNonBlank(detail.noticeType, row.noticeType));
  add('Project', detail.projectName);
  add('EBRD project ID', detail.projectId);
  add('Client', detail.clientName);
  add('Published', firstNonBlank(detail.publicationDate, row.published));
  add('Closing (UK time)', row.closing);
  add('Contact', detail.contactName);
  add('Contact e-mail', detail.contactEmail);
  add('Tender documents', detail.respondUrl);
  return lines.join('\n');
}

export interface EbrdMapOptions {
  readonly countries: CountryContext;
  /** The notice's public page, used as its source link. */
  readonly noticeUrl: string;
}

/** One ECEPP notice (listing row + notice page) as a `SourceNotice`; null when the row has no id. */
export function mapEbrdNotice(
  row: EbrdRow,
  detail: EbrdDetail,
  options: EbrdMapOptions,
): SourceNotice | null {
  if (row.displayId.trim() === '') {
    return null;
  }
  const country = countryOf(row, detail, options.countries);
  const deadline = parseClosingSort(row.closingSort);
  const rawType = firstNonBlank(detail.noticeType, row.noticeType);
  const description = firstNonBlank(detail.exerciseName, row.title);
  const bodyText = composeEbrdBody(row, detail);
  const listing = ebrdListingValues(row);
  return {
    id: truncate(ebrdNoticeId(row.displayId), LIMITS.id),
    source: 'ebrd',
    noticeType: truncate(OPPORTUNITY_BY_TYPE[rawType.toLowerCase()] ?? rawType, LIMITS.noticeType),
    noticeStatus: NOTICE_STATUS,
    language: LANGUAGE,
    title: description,
    description,
    noticeDate: parseDaySlashDate(firstNonBlank(detail.publicationDate, row.published)),
    submissionDate: null,
    deadlineDate: deadline.date,
    deadlineTimeRaw: deadline.clock,
    // "UK Time" per the listing header and the notice page, whatever the country.
    deadlineTimeZoneHint: EBRD_DEADLINE_ZONE,
    countries: country === '' ? [] : [country],
    country: truncate(country, LIMITS.country),
    // ECEPP's own project number; it never resolves to a World Bank project.
    projectId: truncate(detail.projectId, LIMITS.projectId),
    projectName: firstNonBlank(detail.projectName, description),
    bidReference: truncate(detail.eceppId, LIMITS.bidReference),
    procurementGroup: '',
    // ECEPP states a method name ("Open Tender Single Stage"), no short code;
    // the code is left blank rather than invented.
    procurementMethodCode: '',
    procurementMethodName: truncate(detail.method, LIMITS.procurementMethodName),
    contact: {
      name: truncate(detail.contactName, LIMITS.contactName),
      organization: truncate(detail.clientName, LIMITS.contactOrganization),
      email: truncate(detail.contactEmail, LIMITS.contactEmail),
      phone: '',
      address: '',
      country: truncate(country, LIMITS.contactCountry),
      webUrl: truncate(detail.respondUrl, LIMITS.contactWebUrl),
    },
    bodyHtml: linesToHtml(bodyText),
    bodyText,
    estimatedValue: null,
    categoryHint: categoryHint(detail),
    audienceHint: null,
    opportunity: PLAIN_OPPORTUNITY,
    attachments: [],
    sourceUrl: options.noticeUrl,
    listingHash: listingHash(listing),
    contentHash: contentHash({ listing, detail }),
    rawPayload: { listing, detail },
  };
}
