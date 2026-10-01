import { letterFacts, TOR_LETTER_SYSTEM_PROMPT, type TorLetterInput } from '@pintell/ai';
import type { Locale, TorLetter, TorLetterBody } from '@pintell/contracts';
import { formatDeadlineUtc } from '@pintell/search';

import { tokensForChars } from '../models/quota-hold.js';
import type { LetterNoticeFacts } from './tor-letter.repository.js';

const MAX_EMAIL = 320;
const REQUEST_OVERHEAD_CHARS = 300;

function present(value: string | null | undefined): string | null {
  const text = value?.trim() ?? '';
  return text === '' ? null : text;
}

/**
 * The letter's facts: the notice's title, reference, contact and deadline,
 * and the organization's name — nothing else. Unknown facts stay null and
 * become placeholders in the letter, never guesses. A recipient named by the
 * vendor replaces the notice's contact name.
 */
export function letterInput(
  notice: LetterNoticeFacts,
  organizationName: string,
  body: TorLetterBody,
  today: Date,
): TorLetterInput {
  const address = [notice.contactAddress, notice.contactCity, notice.contactCountry]
    .map(present)
    .filter((part): part is string => part !== null)
    .join(', ');
  return {
    locale: body.locale,
    notice: {
      title: present(notice.title) ?? present(notice.projectName) ?? '',
      reference: present(notice.bidReference),
      projectName: present(notice.projectName),
      procuringEntity: present(notice.contactOrganization),
      contactName: present(body.recipientName) ?? present(notice.contactName),
      contactEmail: present(notice.contactEmail),
      contactAddress: address === '' ? null : address,
      deadline: notice.deadlineAt === null ? null : formatDeadlineUtc(notice.deadlineAt),
      country: present(notice.country),
    },
    sender: { companyName: organizationName },
    documents: 'tor',
    date: today.toISOString().slice(0, 10),
    senderNotes: present(body.notes),
  };
}

/** The prompt the letter will send, as estimated for the reservation. */
export function letterPromptTokens(input: TorLetterInput): number {
  return tokensForChars(
    TOR_LETTER_SYSTEM_PROMPT.length +
      JSON.stringify(letterFacts(input)).length +
      REQUEST_OVERHEAD_CHARS,
  );
}

const SUBJECT_PREFIX: Readonly<Record<Locale, string>> = {
  en: 'Request for the Terms of Reference',
  uz: "Texnik topshiriqni so'rash",
  ru: 'Запрос технического задания',
};

/** Deterministic, built from the notice's own title and reference. */
export function letterSubject(input: TorLetterInput): string {
  const title = input.notice.title.trim();
  const named =
    title === '' ? SUBJECT_PREFIX[input.locale] : `${SUBJECT_PREFIX[input.locale]}: ${title}`;
  return input.notice.reference === null ? named : `${named} (${input.notice.reference})`;
}

export function letterRecipient(input: TorLetterInput): TorLetter['recipient'] {
  const email = input.notice.contactEmail ?? null;
  return {
    name: input.notice.contactName ?? null,
    organization: input.notice.procuringEntity ?? null,
    email: email !== null && email.length <= MAX_EMAIL ? email : null,
  };
}
