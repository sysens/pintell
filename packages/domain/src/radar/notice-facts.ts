import type { RadarEvidence, RadarFinding, RadarResult } from '@pintell/contracts';

import { clockIn, textDeadline } from './deadline-text.js';
import { noticeFields, noticeText } from './evidence.js';
import type { RadarNotice } from './inputs.js';
import { isOpportunity } from './notice-period.js';
import { amendmentMarker, emailsIn, isWebmail, referenceKey, referencesIn } from './notice-text.js';
import { editSimilarity } from './similarity.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

/**
 * The published deadline field against the deadline the notice's text
 * states. The text is the issuer's own document; the field is a copy. A
 * text deadline earlier than the field is the dangerous case: a bidder who
 * trusts the field arrives late.
 */
export function deadlineText(notice: RadarNotice): RadarResult {
  const code = 'deadline_text';
  if (!isOpportunity(notice)) {
    return notApplicable(code, 'not_opportunity');
  }
  if (notice.bodyText.trim() === '') {
    return notChecked(code, 'no_body_text');
  }
  const stated = textDeadline(notice.bodyText);
  if (stated === null || notice.deadlineDate === null) {
    return notChecked(code, 'no_deadline');
  }
  const fieldTime = clockIn(notice.deadlineTime ?? '');
  const facts = {
    fieldDate: notice.deadlineDate,
    fieldTime,
    textDate: stated.date,
    textTime: stated.time,
    textZone: stated.zone,
  };
  const proof = [
    noticeFields(
      notice,
      { 'Submission deadline': notice.deadlineDate, 'Deadline time': notice.deadlineTime },
      [notice.deadlineDate],
    ),
    noticeText(notice, stated.quote, [stated.printed, stated.zone]),
  ];
  if (stated.date !== notice.deadlineDate) {
    const severity = stated.date < notice.deadlineDate ? 'high' : 'medium';
    return signal(code, [finding('deadline_date_differs', severity, 'verified', facts, proof)]);
  }
  if (stated.time !== null && fieldTime !== null && stated.time !== fieldTime) {
    return signal(code, [finding('deadline_time_differs', 'low', 'verified', facts, proof)]);
  }
  if (stated.time === null && fieldTime !== null) {
    return signal(code, [finding('deadline_time_not_stated', 'low', 'verified', facts, proof)]);
  }
  return clear(code, facts);
}

/** The reference field against the references the text prints. */
export function referenceText(notice: RadarNotice): RadarResult {
  const code = 'reference_text';
  const field = referenceKey(notice.bidReference);
  if (field === '') {
    return notChecked(code, 'no_reference');
  }
  if (notice.bodyText.trim() === '') {
    return notChecked(code, 'no_body_text');
  }
  const printed = referencesIn(notice.bodyText);
  if (printed.length === 0 || referenceKey(notice.bodyText.replace(/\s+/g, '')).includes(field)) {
    return clear(code, { reference: notice.bidReference });
  }
  const nearest = printed
    .map((located) => ({ located, score: editSimilarity(referenceKey(located.value), field) }))
    .sort((left, right) => right.score - left.score)[0];
  // Only a near miss is a discrepancy; an unrelated reference is another contract the notice names.
  if (nearest === undefined || nearest.score < 0.6) {
    return clear(code, { reference: notice.bidReference });
  }
  const facts = { field: notice.bidReference, text: nearest.located.value };
  return signal(code, [
    finding('reference_differs', 'low', 'verified', facts, [
      noticeFields(notice, { Reference: notice.bidReference }, [notice.bidReference]),
      noticeText(notice, nearest.located.quote, [nearest.located.value]),
    ]),
  ]);
}

/** The contact e-mail field against the addresses the text gives. */
export function contactEmailText(notice: RadarNotice): RadarResult {
  const code = 'contact_email_text';
  const field = (notice.contactEmail ?? '').trim().toLowerCase();
  if (field === '') {
    return notChecked(code, 'no_contact_email');
  }
  const printed = emailsIn(notice.bodyText);
  if (printed.length === 0 || printed.some((located) => located.value.toLowerCase() === field)) {
    return clear(code, { email: field });
  }
  const first = printed[0];
  if (first === undefined) {
    return clear(code, { email: field });
  }
  const facts = { field, text: printed.map((located) => located.value).join(', ') };
  return signal(code, [
    finding('contact_email_differs', 'medium', 'verified', facts, [
      noticeFields(notice, { 'Contact e-mail': notice.contactEmail }, [notice.contactEmail]),
      noticeText(notice, first.quote, [first.value]),
    ]),
  ]);
}

const SUBMIT =
  /submi|deliver|send|sent to|address|soumi|envoy|presentar|enviar|направ|подат|представ/iu;

/** A pre-award notice's free webmail addresses, from its text and its contact field. */
interface WebmailUse {
  readonly notice: RadarNotice;
  readonly emails: readonly string[];
  readonly proof: RadarEvidence;
  /** Bids or expressions of interest are to be sent there, as `webmailContact`'s medium. */
  readonly submit: boolean;
}

const webmailCache = new WeakMap<readonly RadarNotice[], WebmailUse[]>();

/** Worked out once per project: every notice of it is checked against the same list. */
function webmailUses(notices: readonly RadarNotice[]): WebmailUse[] {
  let uses = webmailCache.get(notices);
  if (uses === undefined) {
    uses = notices.flatMap((notice): WebmailUse[] => {
      if (notice.noticeType === 'Contract Award') {
        return [];
      }
      const printed = emailsIn(notice.bodyText).filter((item) => isWebmail(item.value));
      const field = (notice.contactEmail ?? '').trim();
      const emails = [...printed.map((item) => item.value), ...(isWebmail(field) ? [field] : [])];
      const first = printed[0];
      return emails.length === 0
        ? []
        : [
            {
              notice,
              emails: [...new Set(emails.map((email) => email.toLowerCase()))],
              proof:
                first === undefined
                  ? noticeFields(notice, { 'Contact e-mail': field }, [field])
                  : noticeText(notice, first.quote, [first.value]),
              submit: printed.some((item) => SUBMIT.test(item.quote)),
            },
          ];
    });
    webmailCache.set(notices, uses);
  }
  return uses;
}

/**
 * The buyer's other notices that gave a free webmail address (TenderRadar's
 * R20 read every pre-award notice of the project): ask which address is
 * official before sending anything, even where this notice's own is clean.
 * Medium only where one of them asked for submissions there, as for the
 * notice's own address: at a flat medium it held Submit on 342 of 577 open
 * World Bank tenders (2026-12-04), most of them over a contact field.
 */
function buyerWebmail(notice: RadarNotice, projectNotices: readonly RadarNotice[]): RadarFinding[] {
  const others = webmailUses(projectNotices)
    .filter((use) => use.notice.id !== notice.id)
    .sort((left, right) =>
      (right.notice.noticeDate ?? '').localeCompare(left.notice.noticeDate ?? ''),
    );
  const latest = others[0];
  if (latest === undefined) {
    return [];
  }
  const emails = [...new Set(others.flatMap((use) => use.emails))];
  return [
    finding(
      'webmail_contact_buyer',
      others.some((use) => use.submit) ? 'medium' : 'low',
      'verified',
      { emails: emails.slice(0, 5).join(', '), notices: others.length, latest: latest.notice.id },
      others.slice(0, 3).map((use) => use.proof),
    ),
  ];
}

/**
 * A free webmail address among the notice's contacts. Many implementing
 * units do use one; it matters most where bids or expressions of interest are
 * to be sent there, which is when the finding is medium.
 */
export function webmailContact(
  notice: RadarNotice,
  projectNotices: readonly RadarNotice[] = [],
): RadarResult {
  const code = 'webmail_contact';
  const field = (notice.contactEmail ?? '').trim();
  const printed = emailsIn(notice.bodyText);
  const findings: RadarFinding[] = buyerWebmail(notice, projectNotices);
  if (field === '' && printed.length === 0 && findings.length === 0) {
    return notChecked(code, 'no_contact_email');
  }
  for (const located of printed.filter((item) => isWebmail(item.value))) {
    const severity = SUBMIT.test(located.quote) ? 'medium' : 'low';
    findings.push(
      finding('webmail_contact', severity, 'verified', { email: located.value }, [
        noticeText(notice, located.quote, [located.value]),
      ]),
    );
  }
  if (
    field !== '' &&
    isWebmail(field) &&
    !printed.some((item) => item.value.toLowerCase() === field.toLowerCase())
  ) {
    findings.push(
      finding('webmail_contact', 'low', 'verified', { email: field }, [
        noticeFields(notice, { 'Contact e-mail': field }, [field]),
      ]),
    );
  }
  return findings.length === 0
    ? clear(code, { emails: printed.length + (field === '' ? 0 : 1) })
    : signal(code, findings);
}

/**
 * Whether this notice was amended. The Bank republishes an amendment in place
 * (same id, amendment text on top), so the marker in the opening is the
 * evidence; a later notice for the same reference is reported by `retender`.
 */
export function amendment(notice: RadarNotice): RadarResult {
  const code = 'amendment';
  if (!isOpportunity(notice)) {
    return notApplicable(code, 'not_opportunity');
  }
  if (notice.bodyText.trim() === '') {
    return notChecked(code, 'no_body_text');
  }
  const marker = amendmentMarker(notice.bodyText);
  if (marker === null) {
    return clear(code, {});
  }
  const stated = textDeadline(notice.bodyText);
  return signal(code, [
    finding(
      'amended_in_place',
      'info',
      'verified',
      { marker: marker.marker, deadline: stated?.date ?? null, time: stated?.time ?? null },
      [noticeText(notice, marker.quote, [marker.marker])],
    ),
  ]);
}
