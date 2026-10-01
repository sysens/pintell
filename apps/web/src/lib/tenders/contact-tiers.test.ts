import type { Contact, ContactGroup } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { contactTiers, nameAtAddress } from './contact-tiers';

function contact(name: string | null, email: string | null, extra: Partial<Contact> = {}): Contact {
  return {
    name,
    role: null,
    organization: 'Asian Development Bank',
    email,
    alternateEmails: [],
    phone: null,
    address: null,
    country: null,
    website: null,
    purpose: null,
    context: null,
    origin: 'notice_fields',
    sameAsPrimary: false,
    emailSource: null,
    confidence: 0.9,
    teamLeadSlug: null,
    links: [],
    ...extra,
  };
}

describe('contactTiers', () => {
  it('shows a Bank-team person once, at the stronger tier, matched by name', () => {
    const groups: ContactGroup[] = [
      { tier: 'notice', contacts: [contact('Md. Sohel Rana', 'mrana@adb.org')] },
      {
        tier: 'bank',
        contacts: [
          contact('Md Sohel  Rana', null, { teamLeadSlug: 'md-sohel-rana', confidence: 0.3 }),
          contact('Ayako Inagaki', 'ainagaki@adb.org'),
        ],
      },
    ];
    const tiers = contactTiers(groups);
    expect(tiers.map((group) => [group.tier, group.contacts.map((entry) => entry.name)])).toEqual([
      ['notice', ['Md. Sohel Rana']],
      ['bank', ['Ayako Inagaki']],
    ]);
    // The profile link of the dropped entry is kept on the stronger one.
    expect(tiers[0]?.contacts[0]?.teamLeadSlug).toBe('md-sohel-rana');
  });

  it('matches by address, alternate addresses included, and drops an emptied tier', () => {
    const groups: ContactGroup[] = [
      {
        tier: 'body',
        contacts: [contact(null, 'piu@mof.gov.uz', { alternateEmails: ['J.Doe@worldbank.org'] })],
      },
      { tier: 'bank', contacts: [contact('John Doe', 'j.doe@worldbank.org')] },
    ];
    expect(contactTiers(groups).map((group) => group.tier)).toEqual(['body']);
  });
});

describe('nameAtAddress', () => {
  it('names the person the tender lists at an address, ignoring case', () => {
    const groups: ContactGroup[] = [
      { tier: 'notice', contacts: [contact('Md. Sohel Rana', 'mrana@adb.org')] },
    ];
    expect(nameAtAddress(groups, 'MRana@adb.org')).toBe('Md. Sohel Rana');
    expect(nameAtAddress(groups, 'other@adb.org')).toBeNull();
  });
});
