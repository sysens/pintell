import { describe, expect, it } from 'vitest';

import { TAJIKISTAN_BLOCK, UZBEKISTAN_BLOCK } from './__fixtures__/address-blocks.js';
import { tier } from './__fixtures__/contact-helpers.js';
import { buildContacts } from './contacts.js';
import { splitTeamLeadNames } from './team-leads.js';

describe('tier assembly', () => {
  it('returns the three tiers in priority order', () => {
    const result = buildContacts({
      fields: {
        name: 'Mirodil Khusanov',
        email: 'piuinsonprocurement@gmail.com',
        phone: '+998712395976',
      },
      bodyText: UZBEKISTAN_BLOCK,
      teamLeads: splitTeamLeadNames('Marina Novikova,Vlad Alexandru Grigoras'),
    });
    expect(result.groups.map((group) => [group.tier, group.priority])).toEqual([
      ['notice', 1],
      ['body', 2],
      ['bank', 3],
    ]);
    expect(result.total).toBe(result.groups.reduce((sum, group) => sum + group.contacts.length, 0));
  });

  it('does not repeat an address already published as a field', () => {
    const body = tier(
      {
        fields: { name: 'Mirodil Khusanov', email: 'piuinsonprocurement@gmail.com' },
        bodyText: UZBEKISTAN_BLOCK,
      },
      'body',
    );
    const every = body.flatMap((contact) => [contact.email, ...contact.alternateEmails]);
    expect(every).not.toContain('piuinsonprocurement@gmail.com');
  });

  it('flags the same person at a second address rather than dropping them', () => {
    const body = tier(
      {
        fields: { name: 'Mirodil Khusanov', email: 'piuinsonprocurement@gmail.com' },
        bodyText: UZBEKISTAN_BLOCK,
      },
      'body',
    );
    const khusanov = body.find((contact) => contact.name !== null);
    expect(khusanov?.email).toBe('m.xusanov@ihma.uz');
    expect(khusanov?.sameAsPrimary).toBe(true);
  });

  it('keeps a delivery address the field does not have', () => {
    // The regression this tier exists for: the field holds the unit's general
    // address, the body the one bids go to.
    const body = tier(
      { fields: { name: 'Daler Satori', email: 'aedpmu@gmail.com' }, bodyText: TAJIKISTAN_BLOCK },
      'body',
    );
    expect(body[0]?.email).toBe('procurement.srasp@gmail.com');
    expect(body[0]?.purpose).toBe('submission');
  });

  it('does not count a phone repeated from the field as a second way to call', () => {
    const body = tier(
      {
        fields: {
          name: 'Mirodil Khusanov',
          email: 'piuinsonprocurement@gmail.com',
          phone: '+998 71 239 59 76',
        },
        bodyText: UZBEKISTAN_BLOCK,
      },
      'body',
    );
    expect(body.map((contact) => contact.phone)).toEqual([null, null]);
  });

  it('gives an award notice with no contact fields no first tier', () => {
    expect(buildContacts({ fields: { name: ' ', email: '' }, bodyText: '' })).toEqual({
      groups: [],
      total: 0,
    });
    expect(buildContacts({ fields: null })).toEqual({ groups: [], total: 0 });
  });

  it('publishes the primary contact as written, tidied', () => {
    const [primary] = tier(
      {
        fields: {
          name: ' Daler Satori ',
          organization: 'PMU',
          address: 'Bokhtar  street\n17',
          website: '',
        },
      },
      'notice',
    );
    expect(primary).toMatchObject({
      tier: 'notice',
      origin: 'notice_fields',
      name: 'Daler Satori',
      organization: 'PMU',
      address: 'Bokhtar street 17',
      website: null,
      // Published as fact, but with no address or phone it reaches nobody.
      confidence: 0.1,
    });
  });

  it('completes a bare web address and drops anything that is not one', () => {
    const site = (website: string): string | null =>
      tier({ fields: { name: 'PMU', website } }, 'notice')[0]?.website ?? null;
    expect(site('www.pmu.uz')).toBe('https://www.pmu.uz/');
    expect(site('https://pmu.uz/eoi?id=1')).toBe('https://pmu.uz/eoi?id=1');
    expect(site('javascript:alert(1)')).toBeNull();
    expect(site('see the portal')).toBeNull();
  });

  it('ranks how likely each entry reaches the right person', () => {
    const body = tier({ fields: null, bodyText: UZBEKISTAN_BLOCK }, 'body');
    const named = body.find((contact) => contact.name !== null);
    const unnamed = body.find((contact) => contact.name === null);
    expect(named?.confidence).toBe(0.8);
    expect(unnamed?.confidence).toBe(0.6);
    const [lead] = tier({ fields: null, teamLeads: ['Koji Nishida'] }, 'bank');
    // A name with no way to reach it.
    expect(lead?.confidence).toBe(0.1);
  });
});

describe('the bank tier names the project’s own bank', () => {
  it('labels an ADB project officer as ADB staff, and the World Bank by default', () => {
    const adb = buildContacts({ fields: null, teamLeads: ['Vijay Kumar Akasam'], bank: 'adb' });
    expect(adb.groups[0]?.contacts[0]).toMatchObject({
      name: 'Vijay Kumar Akasam',
      organization: 'Asian Development Bank',
    });
    const worldBank = buildContacts({ fields: null, teamLeads: ['Mohini Kak'] });
    expect(worldBank.groups[0]?.contacts[0]?.organization).toBe('World Bank');
  });
});
