import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { esrsContactBlock, extractEsrsContacts } from './esrs.js';

// pypdf's output for P177895 (current template) and P171250 (older template),
// page furniture and all: nothing is reformatted to make the parse easier.
const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const CURRENT = fixture('esrs-current.txt');
const OLDER = fixture('esrs-older.txt');

describe('older template', () => {
  const contacts = extractEsrsContacts(OLDER);

  it('reads people with title, address and phone', () => {
    expect(contacts.map((c) => [c.name, c.title, c.email, c.phone])).toEqual([
      ['Maddalena Honorati', 'Senior Economist', 'mhonorati@worldbank.org', '1-202-468103'],
      ['Sandor I. Karacsony', 'Senior Economist', 'skaracsony@worldbank.org', '5220+383 / 4'],
    ]);
  });

  it('does not read the borrower side as Bank contacts', () => {
    const names = contacts.map((c) => c.name);
    expect(names).not.toContain('Republic of Azerbaijan');
    expect(names).not.toContain('Ministry of Labor and Social Protection of the Population');
    expect(contacts).toHaveLength(2);
  });

  it('infers no lead where the template designates none', () => {
    expect(contacts.some((c) => c.isLead)).toBe(false);
  });

  it('survives Windows line endings', () => {
    expect(extractEsrsContacts(OLDER.replace(/\n/g, '\r\n'))).toEqual(contacts);
  });
});

describe('contact block', () => {
  it('ends at the next roman heading', () => {
    const block = esrsContactBlock(CURRENT);
    expect(block).toContain('Graciela Miralles Murciego');
    expect(block).not.toContain('1818 H Street');
    expect(block).not.toContain('Aki Tsuda');
  });

  it('is empty for a document with no contact section', () => {
    expect(esrsContactBlock('A procurement plan, in full.')).toBe('');
    expect(extractEsrsContacts('')).toEqual([]);
    expect(extractEsrsContacts(null)).toEqual([]);
  });
});

describe('current template', () => {
  const contacts = extractEsrsContacts(CURRENT);

  it('reads every person with title and address', () => {
    expect(contacts.map((c) => [c.name, c.title, c.email])).toEqual([
      ['Graciela Miralles Murciego', 'Senior Economist', 'gmiralles@worldbank.org'],
      ['Zhihua Zeng', 'Senior Economist', 'Zzeng@worldbank.org'],
      ['Syed Mehdi Hassan', 'Senior Financial Sector Specialist', 'shassan6@worldbank.org'],
    ]);
  });

  it('publishes no phone, which is not a failure', () => {
    expect(new Set(contacts.map((c) => c.phone))).toEqual(new Set([null]));
  });

  it("takes the lead from the template's own label", () => {
    expect(contacts[0]?.isLead).toBe(true);
    expect(contacts.slice(1).some((c) => c.isLead)).toBe(false);
  });

  it('ignores page furniture and the approval section', () => {
    const names = contacts.map((c) => c.name);
    expect(names).not.toContain('Public Disclosure');
    expect(names).not.toContain('Aki Tsuda');
    expect(contacts).toHaveLength(3);
  });
});

describe('layout edge cases', () => {
  const block = (...lines: string[]): string =>
    ['CONTACT POINT', 'World Bank', ...lines].join('\n');

  it('returns a person whose address the layout lost', () => {
    const found = extractEsrsContacts(
      block(
        'Task Team Leader: Marina Novikova Title: Senior Social Protection Economist',
        'For Official Use Only',
        'For Official Use Only',
        'For Official Use Only',
        'Email: mnovikova@worldbank.org',
      ),
    );
    expect(found[0]).toMatchObject({
      name: 'Marina Novikova',
      title: 'Senior Social Protection Economist',
      email: null,
    });
  });

  it('never claims an address across a second name', () => {
    const found = extractEsrsContacts(
      block(
        'Task Team Leader: Marina Novikova Title: Senior Economist',
        'TTL Contact: Vlad Alexandru Grigoras Job Title: Senior Specialist',
        'Email: vgrigoras@worldbank.org',
      ),
    );
    expect(found.map((c) => c.email)).toEqual([null, 'vgrigoras@worldbank.org']);
  });

  it('treats a name repeated under two labels as one person', () => {
    const found = extractEsrsContacts(
      block(
        'Task Team Leader: Mansur Bustoni Title: Senior Transport Specialist',
        'Email: mbustoni@worldbank.org',
        'TTL Contact: Mansur Bustoni Job Title: Senior Transport Specialist',
        'Email: mbustoni@worldbank.org',
      ),
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.isLead).toBe(true);
  });

  it('keeps a row that printed no title', () => {
    const found = extractEsrsContacts(
      block('Task Team Leader: Saroj Ayush', 'Email: sayush@worldbank.org'),
    );
    expect(found[0]).toMatchObject({
      name: 'Saroj Ayush',
      title: null,
      email: 'sayush@worldbank.org',
    });
  });

  it('skips a label with nothing but punctuation after it', () => {
    expect(extractEsrsContacts(block('Contact: -- Title: Economist'))).toEqual([]);
  });
});
