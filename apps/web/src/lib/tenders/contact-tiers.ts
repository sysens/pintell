import type { Contact, ContactGroup } from '@pintell/contracts';

/** A name as a comparison key: case, dots, commas and spacing ignored. */
function nameKey(name: string | null): string | null {
  if (name === null) {
    return null;
  }
  const key = name.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  return key === '' ? null : key;
}

function addresses(contact: Contact): string[] {
  return [contact.email, ...contact.alternateEmails].flatMap((address) =>
    address === null ? [] : [address.trim().toLowerCase()],
  );
}

/** Whether two entries name the same person: a shared address or the same name. */
function samePerson(left: Contact, right: Contact): boolean {
  const theirs = addresses(right);
  if (addresses(left).some((address) => theirs.includes(address))) {
    return true;
  }
  const key = nameKey(left.name);
  return key !== null && key === nameKey(right.name);
}

/**
 * The contact tiers that list anyone, strongest first. A Bank-team entry for
 * a person the notice already names (same address or same name) is left out:
 * the stronger tier states them better. Its team-lead profile link moves to
 * the entry that is kept.
 */
export function contactTiers(groups: readonly ContactGroup[]): ContactGroup[] {
  const published = groups
    .filter((group) => group.tier !== 'bank')
    .flatMap((group) => group.contacts);
  const bank = groups.filter((group) => group.tier === 'bank').flatMap((group) => group.contacts);
  return groups
    .map((group) => ({
      tier: group.tier,
      contacts:
        group.tier === 'bank'
          ? group.contacts.filter((contact) => !published.some((kept) => samePerson(contact, kept)))
          : group.contacts.map((contact) => {
              if (contact.teamLeadSlug !== null) {
                return contact;
              }
              const twin = bank.find(
                (entry) => entry.teamLeadSlug !== null && samePerson(contact, entry),
              );
              return twin === undefined ? contact : { ...contact, teamLeadSlug: twin.teamLeadSlug };
            }),
    }))
    .filter((group) => group.contacts.length > 0);
}

/** The name of whoever the tender's contacts list at this address, if anyone. */
export function nameAtAddress(groups: readonly ContactGroup[], address: string): string | null {
  const wanted = address.trim().toLowerCase();
  for (const group of groups) {
    for (const contact of group.contacts) {
      if (contact.name !== null && addresses(contact).includes(wanted)) {
        return contact.name;
      }
    }
  }
  return null;
}
