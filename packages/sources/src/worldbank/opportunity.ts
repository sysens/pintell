import type { ApplyChannel, ContactPerson, OpportunityDetails } from '@pintell/contracts';

import { emailsIn } from '../shared/contact-text.js';
import { PLAIN_OPPORTUNITY } from '../shared/opportunity.js';
import { cleanText, collapseWhitespace, truncate } from '../shared/text.js';
import type { SourceOpportunity } from '../types.js';
import type { WorldBankNoticePayload } from './notices-schema.js';
import { type NoticeSubmission, parseNoticeSubmission } from './submission.js';

/** The Bank's announcement of a borrower's procurement to come: an upcoming opportunity. */
export const GENERAL_PROCUREMENT_NOTICE = 'General Procurement Notice';
/** A contract already signed: nothing to submit, whatever contact block it carries. */
const CONTRACT_AWARD = 'Contract Award';

const orNull = (value: string, max: number): string | null =>
  value === '' ? null : truncate(value, max);

/**
 * The addressee: the notice's own block first, then the contact fields the
 * procnotices API carries for about a quarter of records.
 */
function contactOf(
  payload: WorldBankNoticePayload,
  block: NoticeSubmission | null,
): ContactPerson | null {
  const apiAddress = [cleanText(payload.contact_address), cleanText(payload.contact_ctry_name)]
    .map((part) => collapseWhitespace(part))
    .filter((part) => part !== '')
    .join(', ');
  const phone = cleanText(payload.contact_phone_no);
  const emails = [
    ...new Set([...(block?.emails ?? []), ...emailsIn(cleanText(payload.contact_email))]),
  ];
  const contact: ContactPerson = {
    name: orNull(block?.name ?? cleanText(payload.contact_name), 300),
    role: orNull(block?.role ?? '', 300),
    organization: orNull(block?.organization ?? cleanText(payload.contact_organization), 500),
    address: orNull(block?.address ?? apiAddress, 1000),
    phones: [...new Set([...(block?.phones ?? []), ...(phone === '' ? [] : [phone])])]
      .slice(0, 10)
      .map((number) => truncate(number, 120)),
    emails: emails.slice(0, 10),
    ccEmails: (block?.ccEmails ?? []).slice(0, 10),
  };
  const empty =
    contact.name === null &&
    contact.organization === null &&
    contact.address === null &&
    contact.phones.length === 0 &&
    contact.emails.length === 0;
  return empty ? null : contact;
}

function applyChannelOf(
  block: NoticeSubmission | null,
  contact: ContactPerson | null,
): ApplyChannel {
  const email = contact?.emails[0];
  return block?.format?.includes('e-mail') === true && email !== undefined
    ? { kind: 'email', email }
    : { kind: 'none' };
}

/**
 * The universal opportunity facts of one procnotices record. A General
 * Procurement Notice is upcoming; every other invitation is current, and a
 * contract award states none. Sectors are not the notice's: they come from
 * its project.
 */
export function worldBankOpportunity(
  payload: WorldBankNoticePayload,
  noticeType: string,
  bodyHtml: string,
): SourceOpportunity {
  if (noticeType === CONTRACT_AWARD) {
    return PLAIN_OPPORTUNITY;
  }
  const block = bodyHtml === '' ? null : parseNoticeSubmission(bodyHtml);
  const contact = contactOf(payload, block);
  const stated =
    contact !== null || (block?.format ?? null) !== null || (block?.language ?? null) !== null;
  const details: OpportunityDetails | null = stated
    ? {
        submission: {
          contact,
          format: block?.format ?? null,
          language: block?.language ?? null,
          clarificationDeadline: null,
          proposalValidity: null,
        },
        costEstimate: null,
        evaluation: null,
        positions: [],
        applyChannel: applyChannelOf(block, contact),
        engagementMonths: null,
        contractType: null,
        eligibility: {
          openToNonMemberCountries: null,
          personnelCountries: null,
          nationalCountries: [],
        },
        terms: null,
      }
    : null;
  return {
    kind: noticeType === GENERAL_PROCUREMENT_NOTICE ? 'upcoming' : 'current',
    sectorLabels: [],
    sectors: [],
    budgetType: null,
    details,
  };
}
