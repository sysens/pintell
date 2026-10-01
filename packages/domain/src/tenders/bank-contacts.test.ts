import { describe, expect, it } from 'vitest';

import { esrs, tier } from './__fixtures__/contact-helpers.js';
import type { Contact } from './contact-types.js';
import type { ContactsInput } from './contacts.js';
import { splitTeamLeadNames } from './team-leads.js';

describe('bank tier', () => {
  const LEADS = splitTeamLeadNames(
    'Marina Novikova,Solene Marie Paule Rougeaux,Vlad Alexandru Grigoras',
  );
  const bank = (input: Omit<ContactsInput, 'fields'>): readonly Contact[] =>
    tier({ fields: null, teamLeads: LEADS, ...input }, 'bank');

  it('splits team leads and invents no address', () => {
    const contacts = tier(
      {
        fields: null,
        teamLeads: splitTeamLeadNames('Koji Nishida,Irina Voitekhovitch, Jianping Zhao,'),
      },
      'bank',
    );
    expect(contacts.map((c) => c.name)).toEqual([
      'Koji Nishida',
      'Irina Voitekhovitch',
      'Jianping Zhao',
    ]);
    expect(new Set(contacts.map((c) => c.email))).toEqual(new Set([null]));
    expect(new Set(contacts.map((c) => c.organization))).toEqual(new Set(['World Bank']));
  });

  it('attaches stored enrichment and keeps a derived address unconfirmed', () => {
    const [lead] = tier(
      {
        fields: null,
        teamLeads: ['Mohini Kak'],
        enrichment: [
          {
            name: 'Mohini Kak',
            title: 'Senior Health Specialist',
            unit: 'Health, Nutrition & Population',
            workEmail: 'mkak@worldbank.org',
            emailSource: 'pattern',
          },
        ],
      },
      'bank',
    );
    expect(lead).toMatchObject({
      role: 'Senior Health Specialist',
      organization: 'Health, Nutrition & Population',
      email: 'mkak@worldbank.org',
      // Derived, so it must never be presented as confirmed.
      emailSource: 'pattern',
      confidence: 0.5,
      teamLeadSlug: 'mohini-kak',
    });
  });

  it('gives a team lead the address the ESRS published', () => {
    const contacts = bank({
      esrsContacts: esrs([
        'Marina Novikova',
        'Senior Social Protection Economist',
        'mnovikova@worldbank.org',
        'Task Team Leader',
      ]),
    });
    expect(contacts[0]).toMatchObject({
      email: 'mnovikova@worldbank.org',
      role: 'Senior Social Protection Economist',
      // Printed by the World Bank, not derived from the staff pattern.
      emailSource: 'verified',
      origin: 'project_esrs',
      confidence: 0.9,
      teamLeadSlug: null,
    });
  });

  it('keeps the older shape for a lead the ESRS does not name', () => {
    const contacts = bank({
      esrsContacts: esrs([
        'Marina Novikova',
        'Senior Economist',
        'mnovikova@worldbank.org',
        'Task Team Leader',
      ]),
    });
    expect(contacts[1]).toMatchObject({
      name: 'Solene Marie Paule Rougeaux',
      email: null,
      origin: 'project_feed',
    });
  });

  it('lets the feed decide the order', () => {
    const contacts = bank({
      esrsContacts: esrs(
        ['Vlad Alexandru Grigoras', 'Senior Specialist', 'v@worldbank.org', 'TTL Contact'],
        ['Marina Novikova', 'Senior Economist', 'm@worldbank.org', 'Task Team Leader'],
      ),
    });
    expect(contacts.map((c) => c.name)).toEqual([
      'Marina Novikova',
      'Solene Marie Paule Rougeaux',
      'Vlad Alexandru Grigoras',
    ]);
  });

  it('prefers a published title and address over searched ones', () => {
    const contacts = bank({
      enrichment: [
        {
          name: 'Marina Novikova',
          title: 'Economist',
          workEmail: 'guess@worldbank.org',
          countryOffice: 'Tashkent',
        },
      ],
      esrsContacts: esrs([
        'Marina Novikova',
        'Senior Social Protection Economist',
        'mnovikova@worldbank.org',
        'Task Team Leader',
      ]),
    });
    expect(contacts[0]).toMatchObject({
      role: 'Senior Social Protection Economist',
      email: 'mnovikova@worldbank.org',
      // What only the enrichment carries is still kept.
      country: 'Tashkent',
    });
  });

  it('appends someone the ESRS names and the feed does not', () => {
    const contacts = bank({
      esrsContacts: esrs([
        'Aki Tsuda',
        'Senior Social Specialist',
        'atsuda@worldbank.org',
        'TTL Contact',
      ]),
    });
    expect(contacts).toHaveLength(4);
    expect(contacts.at(-1)).toMatchObject({ name: 'Aki Tsuda', email: 'atsuda@worldbank.org' });
  });

  it('matches a transliterated name to the same person', () => {
    const contacts = tier(
      {
        fields: null,
        teamLeads: ['Mirodil Khusanov'],
        esrsContacts: esrs([
          'Mirodil Xusanov',
          'Senior Specialist',
          'mx@worldbank.org',
          'TTL Contact',
        ]),
      },
      'bank',
    );
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({ name: 'Mirodil Khusanov', email: 'mx@worldbank.org' });
  });

  it('behaves exactly as before for a project with no ESRS', () => {
    const contacts = bank({});
    expect(contacts).toHaveLength(3);
    expect(new Set(contacts.map((c) => c.origin))).toEqual(new Set(['project_feed']));
  });

  it('still builds the tier when the feed names nobody (P509487)', () => {
    const contacts = tier(
      {
        fields: null,
        teamLeads: [],
        esrsContacts: esrs(
          [
            'Mansur Bustoni',
            'Senior Transport Specialist',
            'mbustoni@worldbank.org',
            'Task Team Leader',
          ],
          ['Saroj Ayush', 'Senior Transport Specialist', 'sayush@worldbank.org', 'TTL Contact'],
        ),
      },
      'bank',
    );
    expect(contacts.map((c) => c.name)).toEqual(['Mansur Bustoni', 'Saroj Ayush']);
    expect(contacts.every((c) => c.email !== null)).toBe(true);
  });

  it('merges the two publications rather than letting one replace the other (P177895)', () => {
    const contacts = tier(
      {
        fields: null,
        teamLeads: ['Blerta Qerimi', 'Syed Mehdi Hassan'],
        esrsContacts: esrs(
          [
            'Graciela Miralles Murciego',
            'Senior Economist',
            'gmiralles@worldbank.org',
            'Task Team Leader',
          ],
          ['Zhihua Zeng', 'Senior Economist', 'Zzeng@worldbank.org', 'TTL Contact'],
          [
            'Syed Mehdi Hassan',
            'Senior Financial Sector Specialist',
            'shassan6@worldbank.org',
            'TTL Contact',
          ],
        ),
      },
      'bank',
    );
    expect(contacts.map((c) => [c.name, c.email !== null])).toEqual([
      ['Blerta Qerimi', false],
      ['Syed Mehdi Hassan', true],
      ['Graciela Miralles Murciego', true],
      ['Zhihua Zeng', true],
    ]);
  });
});
