import type { RadarFinding, RadarResult } from '@pintell/contracts';

import { window } from './deadline-text.js';
import { noticeText } from './evidence.js';
import type { RadarInput, RadarNotice } from './inputs.js';
import { isOpportunity } from './notice-period.js';
import { REGULATIONS_EDITION } from './regulations.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

/** The Regulations' editions by the date or ordinal a notice prints. */
const EDITIONS: readonly (readonly [RegExp, number])[] = [
  [/september,? 2025|seventh edition|7th edition/i, 7],
  [/february,? 2025|sixth edition|6th edition/i, 6],
  [/september,? 2023|fifth edition|5th edition/i, 5],
  [/november,? 2020|fourth edition|4th edition/i, 4],
  [/(?:july|august),? 2018|third edition|3rd edition/i, 3],
  [/november,? 2017|second edition|2nd edition/i, 2],
  [/july,? 2016|first edition|1st edition/i, 1],
];
const CITATION = /Procurement Regulations for (?:IPF )?Borrowers[^.]{0,200}/iu;
const GUIDELINES =
  /Guidelines:?\s*(?:Selection and Employment of Consultants|Procurement of Goods)[^.]{0,160}/iu;

interface Citation {
  readonly notice: RadarNotice;
  readonly edition: number;
  readonly quote: string;
  readonly printed: string;
}

function citation(notice: RadarNotice): Citation | null {
  const text = notice.bodyText.replace(/\s+/g, ' ');
  const match = CITATION.exec(text);
  if (match === null) {
    return null;
  }
  for (const [pattern, edition] of EDITIONS) {
    const printed = pattern.exec(match[0]);
    if (printed !== null) {
      return {
        notice,
        edition,
        printed: printed[0],
        quote: window(text, match.index, match.index + match[0].length),
      };
    }
  }
  return null;
}

/** The 7th edition (September 2025): the one the radar's rule paragraphs are numbered by. */
export const CURRENT_EDITION = REGULATIONS_EDITION;
const CURRENT_SINCE = '2025-09-01';

/** The edition the notice cites; null when it cites none the radar reads. */
export function citedEdition(notice: RadarNotice): number | null {
  return citation(notice)?.edition ?? null;
}

/**
 * The notice cites an older edition of the Regulations than its own buyer
 * already used, or than the 7th once that was out (TenderRadar's R21), or the
 * pre-2016 Guidelines on a project approved under the Regulations. Often
 * right (the Legal Agreement fixes the edition), so it is information: ask
 * which edition governs before relying on a clause number.
 */
export function regulationsEdition(input: RadarInput): RadarResult {
  const code = 'regulations_edition';
  const { notice } = input;
  if (!isOpportunity(notice)) {
    return notApplicable(code, 'not_opportunity');
  }
  if (notice.bodyText.trim() === '') {
    return notChecked(code, 'no_body_text');
  }
  const findings: RadarFinding[] = [];
  const own = citation(notice);
  const approval = input.project?.approvalDate ?? null;
  const guidelines = GUIDELINES.exec(notice.bodyText.replace(/\s+/g, ' '));
  if (guidelines !== null && approval !== null && approval >= '2016-07-01') {
    findings.push(
      finding('regulations_older_edition', 'low', 'inferred', { cited: 'Guidelines', approval }, [
        noticeText(notice, guidelines[0], ['Guidelines']),
      ]),
    );
  }
  if (own !== null && own.edition < CURRENT_EDITION && (notice.noticeDate ?? '') >= CURRENT_SINCE) {
    findings.push(
      finding(
        'regulations_superseded_edition',
        'info',
        'inferred',
        { cited: own.edition, published: notice.noticeDate },
        [noticeText(notice, own.quote, [own.printed])],
      ),
    );
  }
  if (own !== null) {
    const newer = input.projectNotices
      .map(citation)
      .filter(
        (item): item is Citation =>
          item !== null &&
          item.edition > own.edition &&
          (item.notice.noticeDate ?? '') < (notice.noticeDate ?? ''),
      )
      .sort((left, right) => right.edition - left.edition)[0];
    if (newer !== undefined) {
      findings.push(
        finding(
          'regulations_older_edition',
          'info',
          'verified',
          {
            cited: own.edition,
            newer: newer.edition,
            newerNotice: newer.notice.id,
            newerDate: newer.notice.noticeDate,
          },
          [
            noticeText(notice, own.quote, [own.printed]),
            noticeText(newer.notice, newer.quote, [newer.printed]),
          ],
        ),
      );
    }
  }
  return findings.length === 0
    ? clear(code, { edition: own?.edition ?? null })
    : signal(code, findings);
}
