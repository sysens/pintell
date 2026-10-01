import type { ContactPerson } from '@pintell/contracts';

import { emailsIn } from '../shared/contact-text.js';
import { collapseWhitespace, truncate } from '../shared/text.js';
import type { CsrnAgencyContact, CsrnDataSheet } from './datasheet-parser.js';
import type { CsrnDetail } from './detail-parser.js';

/** A person the CSRN names, before the correspondence contact is chosen among them. */
interface NamedPerson {
  readonly name: string;
  readonly role: string;
  readonly organization: string;
  readonly address: string;
  readonly phones: readonly string[];
  readonly emails: readonly string[];
}

/** `"Phone: +63 2 8632 4784 Fax: (63-2)741-7961; (63-2)632-6816"`. */
const PHONE_LABELS = /\b(Phone|Tel|Fax)\s*:\s*/giu;

/** The numbers in a printed phone line, a fax number kept apart by its own label. */
export function phonesIn(text: string): string[] {
  const numbers: string[] = [];
  const parts = text.split(PHONE_LABELS);
  // split() with a capturing group alternates text and label: [lead, label, value, label, value…]
  for (let index = 1; index < parts.length; index += 2) {
    const label = (parts[index] ?? '').toLowerCase();
    for (const value of (parts[index + 1] ?? '').split(';')) {
      const number = collapseWhitespace(value);
      if (number !== '') {
        numbers.push(label === 'fax' ? `Fax ${number}` : number);
      }
    }
  }
  if (numbers.length === 0 && collapseWhitespace(text) !== '') {
    numbers.push(collapseWhitespace(text));
  }
  return numbers;
}

/** Name words that identify a person: initials and honorifics are left out. */
function nameWords(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .split(/[^\p{L}]+/u)
      .filter((word) => word.length > 1 && !['mr', 'ms', 'mrs', 'dr', 'md'].includes(word)),
  );
}

/** Whether two printed names are the same person ("Cecile Sarfati", "Cecile H. Sarfati"). */
export function sameName(left: string, right: string): boolean {
  const [shorter, longer] = [nameWords(left), nameWords(right)].sort(
    (first, second) => first.size - second.size,
  );
  if (shorter === undefined || longer === undefined || shorter.size < 2) {
    return false;
  }
  return [...shorter].every((word) => longer.has(word));
}

function people(profile: CsrnDetail, agency: CsrnAgencyContact | null): NamedPerson[] {
  const found: NamedPerson[] = [
    {
      name: profile.inquiriesName,
      role: profile.inquiriesDesignation,
      organization: profile.inquiriesOrganization,
      address: '',
      phones: [],
      emails: emailsIn(profile.inquiriesEmail),
    },
    {
      name: profile.officerName,
      role: profile.officerDesignation,
      organization: profile.officerOrganization,
      address: '',
      phones: [],
      emails: emailsIn(profile.officerEmail),
    },
  ];
  if (agency !== null) {
    found.push({
      name: agency.name,
      role: agency.designation,
      organization: agency.organization,
      address: agency.address,
      phones: phonesIn(agency.phone),
      emails: emailsIn(agency.email),
    });
  }
  return found.filter((person) => person.name !== '');
}

function toContact(person: NamedPerson, name: string): ContactPerson {
  const text = (value: string, max: number): string | null =>
    value === '' ? null : truncate(value, max);
  return {
    name: text(name, 300),
    role: text(person.role, 300),
    organization: text(person.organization, 500),
    address: text(person.address, 1000),
    phones: person.phones.slice(0, 10).map((phone) => truncate(phone, 120)),
    emails: person.emails.slice(0, 10).filter((email) => email.length <= 320),
    ccEmails: [],
  };
}

/**
 * The person a vendor writes to. A request for proposals names them in its
 * data sheet ("Correspondence concerning the RFP is sent to") by name only;
 * their title and address are borrowed from whichever person the CSRN
 * describes under the same name. Without a data sheet, the CSRN's contact
 * for inquiries, else its project officer.
 */
export function correspondenceContact(
  profile: CsrnDetail,
  dataSheet: CsrnDataSheet | null,
): ContactPerson | null {
  const named = people(profile, dataSheet?.executingAgencyContact ?? null);
  const addressee = dataSheet?.correspondenceName ?? '';
  if (addressee !== '') {
    const match = named.find((person) => sameName(person.name, addressee));
    return toContact(
      match ?? { name: addressee, role: '', organization: '', address: '', phones: [], emails: [] },
      addressee,
    );
  }
  const [first] = named;
  return first === undefined ? null : toContact(first, first.name);
}
