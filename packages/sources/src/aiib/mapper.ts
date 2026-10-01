import type { TenderCategory } from '@pintell/contracts';

import { contentHash, sha256Hex } from '../shared/hash.js';
import { PLAIN_OPPORTUNITY } from '../shared/opportunity.js';
import {
  NOTICE_FIELD_LIMITS as LIMITS,
  collapseWhitespace,
  firstNonBlank,
  linesToHtml,
  truncate,
} from '../shared/text.js';
import type { CategoryHint, CountryContext, SourceAttachment, SourceNotice } from '../types.js';
import {
  aiibCountry,
  aiibDate,
  aiibNoticeType,
  aiibOpportunityKind,
  aiibTitle,
  isAiibAward,
} from './fields.js';
import type { AiibRow } from './listing-parser.js';

const AIIB_ORIGIN = 'https://www.aiib.org';
const STATUS = 'Published';
const LANGUAGE = 'English';

/**
 * The fields that name a register row and do not change once it is published.
 * The deadline, a signing date filled in later and the sector are left out, so
 * revising them updates the row instead of adding a second one. An award also
 * needs its lot, winner and price: one award document lists every contract it covers.
 */
const NOTICE_KEY = ['dc', 'id', 'pj', 'tp', 'mb'] as const;
const AWARD_KEY = [...NOTICE_KEY, 'ds', 'cr', 'pc'] as const;
const ALL_FIELDS = [...AWARD_KEY, 'cd', 'sd', 'st', 'ct'] as const;

/** AIIB numbers nothing, so the row's lasting fields form its key. */
export function aiibNoticeId(row: AiibRow): string {
  const fields = isAiibAward(row) ? AWARD_KEY : NOTICE_KEY;
  const identity = fields.map((field) => collapseWhitespace(row[field])).join('\n');
  return `AIIB-${sha256Hex(identity).slice(0, 24)}`;
}

/**
 * The fallback key for a row whose lasting fields match another row's in the
 * same register: every field, so only a verbatim repeat still collides.
 */
export function aiibRowId(row: AiibRow): string {
  const identity = ALL_FIELDS.map((field) => collapseWhitespace(row[field])).join('\n');
  return `AIIB-${sha256Hex(identity).slice(0, 24)}`;
}

function categoryHint(row: AiibRow): CategoryHint | null {
  const type = row.tp.toLowerCase();
  const category: TenderCategory | null = type.includes('consult')
    ? 'consulting'
    : type.includes('work') || type.includes('construction')
      ? 'construction'
      : type.includes('good') || type.includes('supply')
        ? 'supply'
        : null;
  return category === null ? null : { category, rationale: `AIIB notice type: ${row.tp.trim()}` };
}

function documentUrl(path: string): string | null {
  try {
    const url = new URL(path.trim(), AIIB_ORIGIN);
    return url.protocol === 'https:' && url.hostname.endsWith('aiib.org') ? url.href : null;
  } catch {
    return null;
  }
}

function attachment(row: AiibRow, url: string | null): readonly SourceAttachment[] {
  if (url === null) return [];
  return [
    {
      title: aiibTitle(row),
      description: collapseWhitespace(row.tp),
      url,
      kind: 'notice',
      sourceKey: null,
      version: aiibDate(row.id),
    },
  ];
}

function present(value: string): string | null {
  const text = collapseWhitespace(value);
  return text === '' || /^n\/a\b/iu.test(text) ? null : text;
}

/**
 * An award's winner, price and signing date in the award parser's Small
 * Assignment layout, so the award follow-up files AIIB winners like any other.
 */
function awardLines(row: AiibRow): string[] {
  const winner = present(row.cr);
  if (!isAiibAward(row) || winner === null) return [];
  const signed = aiibDate(row.sd);
  const price = present(row.pc);
  return [
    ...(signed === null ? [] : ['Contract Signature Date:', signed]),
    'Awarded Firm(s):',
    winner,
    ...(price === null ? [] : ['Signed Contract Price:', price]),
  ];
}

function body(row: AiibRow): string {
  const award = awardLines(row);
  const labelled: readonly (readonly [string, string])[] = [
    ['Project', row.pj],
    ['Description', row.ds],
    ['Notice type', row.tp],
    ['Country', row.mb],
    ['Sector', row.st],
    ['Category', row.ct],
    ['Published', row.id],
    ['Deadline', row.cd],
    // An award states these in its own block below.
    ...(award.length === 0
      ? ([
          ['Contract recipient', row.cr],
          ['Contract signed', row.sd],
          ['Contract price', row.pc],
        ] as const)
      : []),
  ];
  const lines = labelled.flatMap(([label, value]) => {
    const text = present(value);
    return text === null ? [] : [`${label}: ${text}`];
  });
  return [...lines, ...award].join('\n');
}

/** One AIIB register row as a source notice. No extra detail page is required. */
export function mapAiibNotice(row: AiibRow, countries: CountryContext): SourceNotice {
  const named = aiibCountry(row);
  const countryName = named === null ? '' : countries.canonicalCountry(named);
  const url = documentUrl(row.dc);
  const bodyText = body(row);
  const sector = collapseWhitespace(row.st);
  return {
    id: truncate(aiibNoticeId(row), LIMITS.id),
    source: 'aiib',
    noticeType: truncate(aiibNoticeType(row), LIMITS.noticeType),
    noticeStatus: STATUS,
    language: LANGUAGE,
    title: aiibTitle(row),
    description: firstNonBlank(row.ds, row.pj, row.tp),
    noticeDate: aiibDate(row.id),
    submissionDate: null,
    deadlineDate: aiibDate(row.cd),
    deadlineTimeRaw: '',
    deadlineTimeZoneHint: null,
    countries: countryName === '' ? [] : [countryName],
    country: truncate(countryName, LIMITS.country),
    projectId: '',
    projectName: collapseWhitespace(row.pj),
    bidReference: '',
    procurementGroup: '',
    procurementMethodCode: '',
    procurementMethodName: '',
    contact: {
      name: '',
      organization: '',
      email: '',
      phone: '',
      address: '',
      country: '',
      webUrl: '',
    },
    bodyHtml: linesToHtml(bodyText),
    bodyText,
    estimatedValue: null,
    categoryHint: categoryHint(row),
    audienceHint: null,
    opportunity: {
      ...PLAIN_OPPORTUNITY,
      kind: aiibOpportunityKind(row),
      sectorLabels: sector === '' ? [] : [sector],
    },
    attachments: attachment(row, url),
    sourceUrl: url,
    listingHash: null,
    contentHash: contentHash(row),
    rawPayload: row,
  };
}
