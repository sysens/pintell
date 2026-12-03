import type { RadarFinding, RadarResult, RadarSeverity } from '@pintell/contracts';

import { daysBetween } from './dates.js';
import { textDeadline } from './deadline-text.js';
import { noticeFields, noticeText } from './evidence.js';
import { businessDaysFor } from './holidays/index.js';
import type { RadarNotice } from './inputs.js';
import { methodKind } from './methods.js';
import { amendmentMarker, restatedPublication } from './notice-text.js';
import { finding, notApplicable, notChecked, clear, signal } from './types.js';

export const REOI = 'Request for Expression of Interest';
export const IFB = 'Invitation for Bids';

/** Regulations, Annex XII 7.1 e.: "normally no less than 10 Business Days". */
const EOI_MINIMUM = 10;
/** Regulations 5.36: thirty Business Days for open international competitive procurement. */
const INTERNATIONAL_BID_MINIMUM = 30;

const INTERNATIONAL =
  /international competitive (?:procurement|bidding)|open international|international open|appel d'offres international|licitaci[oó]n p[uú]blica internacional|международн\S* конкур/iu;
// `\b` keeps "national competitive" from matching inside "international competitive".
const NATIONAL =
  /\bnational competitive (?:procurement|bidding)|\bopen national|appel d'offres national|licitaci[oó]n p[uú]blica nacional|(?<!между)национальн\S* конкур/iu;
/** The 30-day rule is the Regulations'; projects under the 2011 Guidelines cite those instead. */
const CITES_REGULATIONS = /Procurement Regulations for (?:IPF )?Borrowers/iu;

export function isOpportunity(notice: RadarNotice): boolean {
  return notice.noticeType === REOI || notice.noticeType === IFB;
}

interface Rule {
  readonly minimum: number;
  readonly rule: 'eoi' | 'international_bid';
  readonly severity: (businessDays: number) => RadarSeverity;
}

function ruleFor(notice: RadarNotice): Rule | 'individual' | null {
  const kind = methodKind(notice.methodCode);
  if (notice.noticeType === REOI) {
    // The 10-day norm is for firms; the Regulations set no minimum for individuals.
    return kind === 'individual'
      ? 'individual'
      : {
          minimum: EOI_MINIMUM,
          rule: 'eoi',
          // Half the norm or less is high: five business days is one working week.
          severity: (days) => (days <= 5 ? 'high' : days <= 7 ? 'medium' : 'low'),
        };
  }
  const international =
    INTERNATIONAL.test(notice.bodyText) && !NATIONAL.test(notice.bodyText.slice(0, 2500));
  if (kind === 'price_competition' && international && CITES_REGULATIONS.test(notice.bodyText)) {
    return {
      minimum: INTERNATIONAL_BID_MINIMUM,
      rule: 'international_bid',
      severity: (days) => (days < 15 ? 'high' : days < 25 ? 'medium' : 'low'),
    };
  }
  return null;
}

const MONTH_NUMBERS: Readonly<Record<string, string>> = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
}; // prettier-ignore

/** "November 20, 2026" or "20 November 2026" as `2026-11-20`. */
function isoFromWords(printed: string): string | null {
  const [first = '', second = '', year = ''] = printed.replace(',', '').split(/\s+/);
  const monthFirst = MONTH_NUMBERS[first.toLowerCase()];
  const month = monthFirst ?? MONTH_NUMBERS[second.toLowerCase()];
  const day = monthFirst === undefined ? first : second;
  return month === undefined ? null : `${year}-${month}-${day.padStart(2, '0')}`;
}

/**
 * Submission period against the bank's minimum. An amended notice is
 * republished with the amendment's date, so its period is measured from the
 * original date the amendment restates, or not at all (a short period
 * measured from an amendment is the false alarm TenderRadar raised).
 *
 * Business days leave out the borrower's public holidays — the country the
 * notice is for — where Pintell holds that country's calendar for every day
 * of the period (holidays/); elsewhere only weekends, and the facts say so
 * (`holidaysCounted: false`).
 */
export function submissionPeriod(notice: RadarNotice): RadarResult {
  const code = 'submission_period';
  if (!isOpportunity(notice)) {
    return notApplicable(code, 'not_opportunity');
  }
  const rule = ruleFor(notice);
  if (rule === 'individual') {
    return notApplicable(code, 'individual_consultant');
  }
  if (rule === null) {
    return notApplicable(code, 'no_rule_for_method', { method: notice.methodCode });
  }
  const amended = amendmentMarker(notice.bodyText);
  const restated = amended === null ? null : restatedPublication(notice.bodyText);
  const published = restated === null ? notice.noticeDate : isoFromWords(restated.value);
  if (amended !== null && restated === null) {
    return notApplicable(code, 'amended_publication_date', { marker: amended.marker });
  }
  if (published === null) {
    return notChecked(code, 'no_publication_date');
  }
  const stated = textDeadline(notice.bodyText);
  const fieldDays =
    notice.deadlineDate === null ? null : daysBetween(published, notice.deadlineDate);
  // A deadline field equal to the notice date is usually a placeholder; the text says the real one.
  const fromText =
    stated !== null &&
    (fieldDays === null || (fieldDays < 2 && stated.date > (notice.deadlineDate ?? '')))
      ? stated
      : null;
  const deadline = fromText?.date ?? notice.deadlineDate;
  if (deadline === null) {
    return notChecked(code, 'no_deadline');
  }
  const count = businessDaysFor(notice.country, published, deadline);
  const businessDays = count?.businessDays ?? 0;
  const calendarDays = daysBetween(published, deadline) ?? 0;
  const facts = {
    published,
    deadline,
    businessDays,
    calendarDays,
    minimum: rule.minimum,
    rule: rule.rule,
    holidaysCounted: (count?.calendar ?? null) !== null,
    holidays: count?.holidays ?? 0,
    workingWeekends: count?.workingWeekends ?? 0,
    country: notice.country,
    // A holiday not dated yet (an Eid, a decree to come) may still shorten the period.
    holidaysPending: (count?.pending.length ?? 0) > 0,
    pendingHolidays: count === null || count.pending.length === 0 ? null : count.pending.join('; '),
  };
  if (businessDays >= rule.minimum) {
    return clear(code, facts);
  }
  const fields = noticeFields(
    notice,
    {
      'Notice date': notice.noticeDate,
      'Submission deadline': notice.deadlineDate,
      'Deadline time': notice.deadlineTime,
    },
    [notice.noticeDate, notice.deadlineDate],
  );
  const proof = [fields];
  if (fromText !== null) {
    proof.push(noticeText(notice, fromText.quote, [fromText.printed]));
  }
  if (restated !== null) {
    proof.push(noticeText(notice, restated.quote, [restated.value]));
  }
  const found: RadarFinding =
    calendarDays < 2
      ? finding('submission_period_typo', 'low', 'inferred', facts, proof)
      : finding('submission_period_short', rule.severity(businessDays), 'verified', facts, proof);
  return signal(code, [found], { minimum: rule.minimum });
}
