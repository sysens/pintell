import type { Contact, RankedContact } from '../contact-types.js';
import { buildContacts, type ContactsInput } from '../contacts.js';
import type { EsrsContact } from '../esrs.js';

/** The contacts of one tier of a built contact set. */
export function tier(input: ContactsInput, name: Contact['tier']): readonly RankedContact[] {
  return buildContacts(input).groups.find((group) => group.tier === name)?.contacts ?? [];
}

/** ESRS rows as the parser returns them, from name/title/email/label tuples. */
export function esrs(
  ...rows: [name: string, title: string, email: string, label: string][]
): EsrsContact[] {
  return rows.map(([name, title, email, label]) => ({
    name,
    title,
    email,
    phone: null,
    label,
    isLead: label === 'Task Team Leader',
  }));
}
