import type { RadarFinding, RadarFindingKind, RadarResult } from '@pintell/contracts';

import { window } from './deadline-text.js';
import { noticeText } from './evidence.js';
import type { RadarNotice } from './inputs.js';
import { methodKind } from './methods.js';
import { REOI } from './notice-period.js';
import { bySeverity, clear, finding, notApplicable, notChecked, signal } from './types.js';

/**
 * Shortlisting criteria that may narrow the field beyond what Annex XII 7.1 f.
 * lists (core business and years in business, relevant experience, technical
 * and managerial capability). Always for a person to judge: a long track
 * record is right for a large assignment and tailored for a small one.
 */
const PATTERNS: readonly (readonly [
  RadarFindingKind,
  RegExp,
  (match: RegExpExecArray) => boolean,
])[] = [
  [
    'criteria_long_experience',
    /(?:at least|minimum(?: of)?|not less than|no less than|не менее)\s*(\d{1,2})\s*(?:\(\w+\)\s*)?(?:years?|лет)[^.;]{0,140}/giu,
    (match) => Number(match[1]) >= 10,
  ],
  [
    'criteria_many_similar',
    /(?:at least|minimum(?: of)?|not less than|no less than|не менее)\s*(\d{1,2})\s*(?:\(\w+\)\s*)?(?:similar|comparable|аналогичн)[^.;]{0,140}/giu,
    (match) => Number(match[1]) >= 5,
  ],
  [
    'criteria_country_experience',
    /[^.;]{0,120}(?:experience|assignments?|projects?)[^.;]{0,60}\bin (?:the )?(?:Republic of )?(?:Uzbekistan|Kazakhstan|Kyrgyz\w*|Tajikistan|Turkmenistan|Afghanistan|Azerbaijan|Georgia|Armenia|Moldova|Mongolia|Karakalpakstan)\b[^.;]{0,80}/giu,
    () => true,
  ],
  [
    'criteria_local_licence',
    /[^.;]{0,80}(?:licen[cs]e|certificate|accreditation)\s+(?:issued\s+)?(?:by|from|in)\s+(?:the\s+)?(?:Republic|Ministry|State|local|national)[^.;]{0,100}/giu,
    () => true,
  ],
  [
    'criteria_turnover',
    // Turnover, revenue, liquid assets, net worth: OP00438519 asks a consultant for USD 2 million
    // of annual revenue and USD 1 million of liquid assets just to be shortlisted.
    /[^.;]{0,80}(?:(?:average )?annual (?:average )?(?:turnover|revenue)|liquid assets|net worth|working capital)[^.;]{0,40}(?:USD|US\$|\$|EUR)\s*[\d.,]+\s*(?:million|mln|m)?[^.;]{0,60}/giu,
    () => true,
  ],
];

/** A criterion stated as an advantage is not a requirement. */
const ADVANTAGE =
  /\b(?:advantage|advantageous|preferred|preferable|desirable|an asset|added value|considered as an? (?:plus|merit)|приветствуется|преимуществ)/iu;
/**
 * "in Uzbekistan or similar countries" opens the door it seems to close. So
 * does a region (Central Asia, the CIS): the check asks about one country
 * only, which is why the place list above names no region.
 */
const ALTERNATIVE =
  /\b(?:or (?:in )?(?:other|similar|comparable)|and\/or|or the region|or in the region|or Central Asia)\b/iu;

/** How many of the buyer's latest REOIs a bid invitation or an award is read with (TenderRadar's R6). */
const BUYER_REOIS = 5;

/**
 * An REOI's own criteria. On any other notice there are none to read, so the
 * buyer's latest firm REOIs are, each graded on its own.
 */
export function restrictiveCriteria(
  notice: RadarNotice,
  projectNotices: readonly RadarNotice[] = [],
): RadarResult {
  const code = 'restrictive_criteria';
  if (notice.noticeType === REOI) {
    if (methodKind(notice.methodCode) === 'individual') {
      return notApplicable(code, 'individual_consultant');
    }
    if (notice.bodyText.trim() === '') {
      return notChecked(code, 'no_body_text');
    }
    const own = criteriaIn(notice);
    return own.length === 0 ? clear(code, {}) : signal(code, own.slice(0, 6));
  }
  let result = buyerResults.get(projectNotices);
  if (result === undefined) {
    result = buyerReois(projectNotices);
    buyerResults.set(projectNotices, result);
  }
  return result;
}

/**
 * The buyer's latest REOIs, read once per notice list: every other notice of
 * the project gets the same result, and reading them again for each of
 * P168233's 1,274 awards took one radar run past three minutes (2026-12-04).
 */
const buyerResults = new WeakMap<readonly RadarNotice[], RadarResult>();

function buyerReois(projectNotices: readonly RadarNotice[]): RadarResult {
  const code = 'restrictive_criteria';
  const reois = projectNotices
    .filter((other) => other.noticeType === REOI && methodKind(other.methodCode) !== 'individual')
    .sort((left, right) => (right.noticeDate ?? '').localeCompare(left.noticeDate ?? ''))
    .slice(0, BUYER_REOIS);
  if (reois.length === 0) {
    return notApplicable(code, 'no_reoi');
  }
  const read = reois.filter((other) => other.bodyText.trim() !== '');
  if (read.length === 0) {
    return notChecked(code, 'no_body_text');
  }
  const found = read.flatMap((other) =>
    criteriaIn(other).map((item) =>
      finding(
        'criteria_buyer_reoi',
        item.severity,
        item.confidence,
        {
          ...item.facts,
          notice: other.id,
          noticeDate: other.noticeDate,
        },
        item.evidence,
      ),
    ),
  );
  const checked = { reois: read.length };
  return found.length === 0
    ? clear(code, checked)
    : signal(code, [...found].sort(bySeverity).slice(0, 6), checked);
}

/** The criteria one REOI states, medium when it asks two kinds of them. */
function criteriaIn(notice: RadarNotice): RadarFinding[] {
  const text = notice.bodyText.replace(/\s+/g, ' ');
  const spans: [number, number][] = [];
  const findings: RadarFinding[] = [];
  for (const [kind, pattern, applies] of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].length;
      const sentence = window(
        text,
        match.index,
        !text.includes('.', end) ? end : text.indexOf('.', end),
      );
      if (
        !applies(match) ||
        ADVANTAGE.test(sentence) ||
        (kind === 'criteria_country_experience' && ALTERNATIVE.test(sentence))
      ) {
        continue;
      }
      if (spans.some(([start, stop]) => match.index < stop && end > start)) {
        continue;
      }
      spans.push([match.index, end]);
      findings.push(
        finding(kind, 'low', 'human_check', { criterion: match[0].trim().slice(0, 220) }, [
          noticeText(notice, sentence, [match[0].trim()]),
        ]),
      );
    }
  }
  const kinds = new Set(findings.map((item) => item.kind));
  return kinds.size >= 2
    ? findings.map((item) => ({ ...item, severity: 'medium' as const }))
    : findings;
}
