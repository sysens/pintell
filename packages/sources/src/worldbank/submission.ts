import { parseHtml } from '../html/dom.js';
import { emailsIn } from '../shared/contact-text.js';
import { collapseWhitespace } from '../shared/text.js';

/** What a notice's own "submit to the address below" block states. */
export interface NoticeSubmission {
  readonly organization: string | null;
  readonly name: string | null;
  readonly role: string | null;
  readonly address: string | null;
  readonly phones: readonly string[];
  readonly emails: readonly string[];
  readonly ccEmails: readonly string[];
  /** The ways it may be sent, as the notice lists them ("in person, by mail, by e-mail"). */
  readonly format: string | null;
  readonly language: string | null;
}

/** "Expressions of Interest … must be delivered / submitted / sent …" — where the block begins. */
const INSTRUCTION =
  /\b(?:expressions?\s+of\s+interest|EOIs?|bids?|applications?|proposals?)\b.{0,200}?\b(?:must|should|shall|are\s+to)\s+be\s+(?:delivered|submitted|sent|received)\b/iu;
/**
 * A labelled line of the block. The label must end in a colon or a full stop
 * ("Attn.", "Tel.:"): "Attention is drawn to…" is prose, not an addressee.
 */
const LABEL =
  /^(attn|attention(?:\s+to)?|address|tel|telephone|phone|mobile|fax|e-?mail|email address|web\s*site|website)\s*(?:\.\s*:?|:)\s*/iu;
const WAYS: readonly (readonly [RegExp, string])[] = [
  [/\bin person\b/iu, 'in person'],
  [/\bby (?:registered )?(?:mail|post)\b/iu, 'by mail'],
  [/\bby courier\b/iu, 'by courier'],
  [/\b(?:by e-?mail|electronically)\b/iu, 'by e-mail'],
];
const LANGUAGE =
  /\b(?:submitted|prepared|written|delivered)\b[^.]{0,60}\bin (?:the )?(English|French|Russian|Spanish|Arabic|Portuguese)\b/iu;
/** Lines read after the instruction: the address block, never the rest of the notice. */
const MAX_BLOCK_LINES = 12;
/** A longer unlabelled line is prose again, not part of the address. */
const MAX_ADDRESS_LINE = 160;
/** A job title is short: "Project Coordinator", "Head of Procurement Unit". */
const MAX_ROLE_CHARS = 80;
const MAX_ROLE_WORDS = 10;
const MAX_NAME_WORDS = 8;
const URL = /https?:\/\/|www\./iu;
const FOOTNOTE = /^\[\d+\]/u;
/** A person addressed without a label: "Mrs. Toktorbaeva Zhyldyz, PIU Director". */
const HONORIFIC = /^(?:mr|mrs|ms|miss|dr|prof)\.?\s+\p{Lu}/iu;
/** What names an organisation or a project, not the person's position in it. */
const NOT_A_ROLE =
  /^(ministry|department|agency|committee|directorate)\b|\b(project|programme|program)$/iu;

const wordCount = (value: string): number => value.split(/\s+/u).filter(Boolean).length;
const startsLowerCase = (value: string): boolean => /^\p{Ll}/u.test(value);

/** A sentence of the notice, not a line of an address block. */
function isProse(line: string): boolean {
  return (
    FOOTNOTE.test(line) ||
    startsLowerCase(line) ||
    line.length > MAX_ADDRESS_LINE ||
    (/[.!?]$/u.test(line) && wordCount(line) >= 6)
  );
}

/** Text that could only be a contact detail or a sentence, never a title or a name. */
function holdsContact(value: string): boolean {
  return (
    emailsIn(value).length > 0 || URL.test(value) || /\d{5,}/u.test(value.replace(/[\s()+-]/gu, ''))
  );
}

function plausibleRole(value: string): boolean {
  return (
    value !== '' &&
    value.length <= MAX_ROLE_CHARS &&
    wordCount(value) <= MAX_ROLE_WORDS &&
    !startsLowerCase(value) &&
    !/[.!?]\s+\p{Lu}/u.test(value) &&
    !holdsContact(value) &&
    !NOT_A_ROLE.test(value)
  );
}

/** The role on an addressee line: all of it when it reads as a title, else its first part, else none. */
function roleOf(parts: readonly string[]): string | null {
  const whole = tidy(parts.join(', ').replace(/\)$/u, ''));
  if (plausibleRole(whole)) {
    return whole;
  }
  const first = tidy((parts[0] ?? '').replace(/\)$/u, ''));
  return plausibleRole(first) ? first : null;
}

function nameOf(value: string): string | null {
  const name = tidy(value);
  return name !== '' &&
    name.length <= MAX_ROLE_CHARS &&
    wordCount(name) <= MAX_NAME_WORDS &&
    !/\d/u.test(name) &&
    !startsLowerCase(name) &&
    !holdsContact(name)
    ? name
    : null;
}

/** The notice's text, one line per paragraph, list item or line break. */
function noticeLines(html: string): string[] {
  const broken = html.replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h[1-6])>/giu, '$&\n');
  return parseHtml(broken)
    .$.root()
    .text()
    .split('\n')
    .map((line) => collapseWhitespace(line))
    .filter((line) => line !== '');
}

const tidy = (value: string): string => value.replace(/[.;,\s]+$/u, '').trim();

function splitPhones(value: string): string[] {
  return value
    .split(/[,;/]|\s{2,}/u)
    .map(tidy)
    .filter((phone) => /\d{5,}/u.test(phone.replace(/\D/gu, '')));
}

/** "Mr. Y – Coordinator", "Mr. Y, Director", "Ms. X (Specialist)" as a name and a role. */
function addressee(value: string): [string | null, string | null] {
  const [person = '', ...rest] = value.split(/\s+[–—-]\s+|,\s+|\s+\(/u);
  return [nameOf(person), roleOf(rest)];
}

/**
 * The submission block of a World Bank notice body: the instruction sentence
 * (how it may be sent, in which language), then the addressee's lines —
 * organisation, "Attention:" name and role, address, telephone, e-mail and
 * copies. Null when the body has no such instruction.
 */
export function parseNoticeSubmission(html: string): NoticeSubmission | null {
  const lines = noticeLines(html);
  const start = lines.findIndex((line) => INSTRUCTION.test(line));
  const instruction = lines[start];
  if (instruction === undefined) {
    return null;
  }
  const organization: string[] = [];
  const address: string[] = [];
  const phones: string[] = [];
  const emails: string[] = emailsIn(instruction);
  const ccEmails: string[] = [];
  let name: string | null = null;
  let role: string | null = null;
  let labelled = false;
  for (const line of lines.slice(start + 1, start + 1 + MAX_BLOCK_LINES)) {
    const label = LABEL.exec(line);
    if (label === null) {
      // Before the first label: the organisation, the short lines right above
      // the addressee (prose in between starts it again); after one: more of
      // the address, until the notice's prose resumes.
      if (isProse(line)) {
        if (labelled) {
          break;
        }
        organization.length = 0;
        continue;
      }
      const found = emailsIn(line);
      if (!labelled && line.endsWith(':')) {
        // A heading ("The address referred to above is:"), not a name.
        continue;
      }
      if (!labelled && name === null && HONORIFIC.test(line)) {
        [name, role] = addressee(line);
      } else if (!labelled) {
        organization.push(tidy(line));
      } else if (found.length > 0) {
        emails.push(...found);
      } else {
        address.push(tidy(line));
      }
      continue;
    }
    labelled = true;
    const current = (label[1] ?? '').toLowerCase();
    const value = line.slice(label[0].length);
    if (current.startsWith('att')) {
      [name, role] = addressee(value.replace(/^to\s*:?\s*/iu, ''));
    } else if (current.startsWith('web')) {
      continue;
    } else if (current === 'address') {
      address.push(tidy(value));
    } else if (/^(tel|telephone|phone|mobile|fax)$/u.test(current)) {
      phones.push(...splitPhones(value));
    } else {
      const [main = '', copies = ''] = value.split(/\bcc\b\s*:?/iu);
      emails.push(...emailsIn(main));
      ccEmails.push(...emailsIn(copies));
    }
  }
  const ways = WAYS.filter(([pattern]) => pattern.test(instruction)).map(([, way]) => way);
  const language = lines
    .map((line) => LANGUAGE.exec(line)?.[1])
    .find((match) => match !== undefined);
  const uniqueEmails = [...new Set(emails)];
  return {
    organization: organization.length === 0 ? null : organization.join(', '),
    name,
    role,
    address: address.length === 0 ? null : address.join(', '),
    phones: [...new Set(phones)],
    emails: uniqueEmails,
    ccEmails: [...new Set(ccEmails)].filter((email) => !uniqueEmails.includes(email)),
    format: ways.length === 0 ? null : ways.join(', '),
    language: language ?? null,
  };
}
