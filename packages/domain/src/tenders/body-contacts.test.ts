import { describe, expect, it } from 'vitest';

import {
  AZERBAIJAN_BLOCK,
  TAJIKISTAN_BLOCK,
  UZBEKISTAN_BLOCK,
} from './__fixtures__/address-blocks.js';
import { extractBodyContacts } from './body-contacts.js';
import { CONTACT_TIER_PRIORITY, blankContact, isReachable } from './contact-types.js';
import { nameKey, samePerson } from './names.js';

describe('extractBodyContacts', () => {
  it('reads a name that runs into the street address', () => {
    const named = extractBodyContacts(AZERBAIJAN_BLOCK).filter((c) => c.name !== null);
    expect(named).toHaveLength(1);
    expect(named[0]).toMatchObject({
      name: 'Fagan Asgarov',
      // The title stops at the house number and does not swallow it.
      role: 'Project Coordinator',
      email: 'fagan.asgarov@esp.az',
      tier: 'body',
      origin: 'notice_body',
    });
  });

  it('reads a bracketed country code as a phone number', () => {
    expect(extractBodyContacts(AZERBAIJAN_BLOCK)[0]?.phone).toBe('(99412) 5253449');
  });

  it("does not file a colleague's address under the named person", () => {
    const found = extractBodyContacts(AZERBAIJAN_BLOCK);
    const asgarov = found.find((c) => c.name !== null);
    expect(asgarov?.alternateEmails).not.toContain('aybeniz.hajiyeva@esp.az');
    // Kept, but nameless: the notice never said whose it is.
    expect(found.filter((c) => c.name === null).map((c) => c.email)).toEqual([
      'aybeniz.hajiyeva@esp.az',
    ]);
  });

  it('files an address under the person its local part names', () => {
    const found = extractBodyContacts(UZBEKISTAN_BLOCK);
    const khusanov = found.find((c) => c.name !== null);
    expect(khusanov?.name).toBe('Mirodil Khusanov');
    expect(khusanov?.role).toBe('Project Coordinator');
    expect(khusanov?.email).toBe('m.xusanov@ihma.uz');
    expect(khusanov?.phone).toBe('+998712395976');
    expect(khusanov?.alternateEmails).not.toContain('s.maxmudov@ihma.uz');
    expect(found.filter((c) => c.name === null).map((c) => c.email)).toContain(
      's.maxmudov@ihma.uz',
    );
  });

  it('reads an address where the notice explains it', () => {
    // The unit mailbox appears twice: first in the sentence that says what it
    // is for, then bare in the sign-off. The first reading wins.
    const unit = extractBodyContacts(UZBEKISTAN_BLOCK).find(
      (c) => c.email === 'piuinsonprocurement@gmail.com',
    );
    expect(unit?.purpose).toBe('submission');
    expect(unit?.context).toContain('must be delivered electronically');
  });

  it('lets delivery wording outrank the inquiry wording beside it', () => {
    const found = extractBodyContacts(TAJIKISTAN_BLOCK);
    expect(found[0]?.name).toBe('Satori D.A.');
    expect(found[0]?.role).toBe('PMU Director');
    expect(found[0]?.purpose).toBe('submission');
  });

  it('labels an address offered only for questions', () => {
    const found = extractBodyContacts(
      'Further information can be obtained at info@agency.gov.kz during office hours.',
    );
    expect(found[0]?.purpose).toBe('enquiry');
  });

  it('labels an address offered for the TOR', () => {
    const found = extractBodyContacts('The Terms of Reference can be requested from tor@pmu.uz.');
    expect(found[0]).toMatchObject({ email: 'tor@pmu.uz', purpose: 'tor' });
  });

  it('yields nothing for an empty body', () => {
    expect(extractBodyContacts('')).toEqual([]);
    expect(extractBodyContacts(null)).toEqual([]);
  });

  it('keeps a named person reachable by phone alone', () => {
    const found = extractBodyContacts('Attn: Mr. John Smith Tel: +998 71 200 30 40');
    expect(found[0]).toMatchObject({ name: 'John Smith', email: null, phone: '+998 71 200 30 40' });
    expect(found[0] && isReachable(found[0])).toBe(true);
  });

  it('does not treat a label or an organisation after "To:" as a person', () => {
    const found = extractBodyContacts(
      'To: The Address below. To: Project Implementation Unit Tel: +998 71 200 30 40',
    );
    expect(found.filter((c) => c.name !== null)).toEqual([]);
  });

  it('does not read a common name as a unit mailbox', () => {
    // `mail` inside Ismail made the legacy reader file his address under anyone.
    const found = extractBodyContacts(
      'Attn: Mr. Rustam Aliev E-mail: ismail.karimov@pmu.uz; r.aliev@pmu.uz',
    );
    const aliev = found.find((c) => c.name === 'Rustam Aliev');
    expect(aliev?.email).toBe('r.aliev@pmu.uz');
    expect(found.filter((c) => c.name === null).map((c) => c.email)).toEqual([
      'ismail.karimov@pmu.uz',
    ]);
  });

  it('does not read a phone out of a word that merely contains a label', () => {
    const found = extractBodyContacts(
      'Attn: Mr. John Smith, Hotel 12345678 E-mail: john.smith@x.uz',
    );
    expect(found[0]?.phone).toBeNull();
  });

  it('decodes entities before reading', () => {
    const found = extractBodyContacts('Attn: Ms. Zarina Rakhimova E-mail:&nbsp;z.rakhimova@pmu.uz');
    expect(found[0]?.email).toBe('z.rakhimova@pmu.uz');
  });
});

describe('name matching', () => {
  it('treats transliteration variants as one person', () => {
    expect(samePerson('Mirodil Khusanov', 'M. Xusanov')).toBe(true);
    expect(nameKey("Sho'ira O‘ktamova")).toBe('shoira oktamova');
  });

  it('keeps different people apart', () => {
    expect(samePerson('Mirodil Khusanov', 'S. Maxmudov')).toBe(false);
  });

  it('never matches on initials alone', () => {
    expect(samePerson('D.A.', 'D.S.')).toBe(false);
  });

  it('folds accents rather than splitting on them', () => {
    expect(nameKey('Jürgen Müller')).toBe('jurgen muller');
  });
});

describe('contact shape', () => {
  it('ranks tiers by source strength', () => {
    expect(CONTACT_TIER_PRIORITY).toEqual({ notice: 1, body: 2, bank: 3 });
  });

  it('does not count a bare name as reachable', () => {
    expect(isReachable({ ...blankContact('bank', 'project_feed'), name: 'A B' })).toBe(false);
  });
});
