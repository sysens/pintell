import { describe, expect, it } from 'vitest';

import { companyNameKey, companySlug } from './companies.js';
import {
  PATTERN_EMAIL_CONFIDENCE,
  classifyProfessionalLink,
  deriveWorkEmail,
  isStaffEmail,
  splitTeamLeadNames,
  teamLeadKey,
  teamLeadKeyFromSlug,
  teamLeadUrlSlug,
} from './team-leads.js';

describe('deriveWorkEmail', () => {
  it('uses first initial and surname at the staff domain, as a labelled candidate', () => {
    expect(deriveWorkEmail('Mohini Kak')).toEqual({
      email: 'mkak@worldbank.org',
      source: 'pattern',
      confidence: PATTERN_EMAIL_CONFIDENCE,
    });
    expect(deriveWorkEmail('Koji Nishida')?.email).toBe('knishida@worldbank.org');
    expect(PATTERN_EMAIL_CONFIDENCE).toBeLessThan(0.8);
  });

  it('keeps middle names out of the address', () => {
    expect(deriveWorkEmail('Solene Marie Paule Rougeaux')?.email).toBe('srougeaux@worldbank.org');
  });

  it('does not treat particles as the surname', () => {
    expect(deriveWorkEmail('Jan van Dijk')?.email).toBe('jdijk@worldbank.org');
  });

  it('folds accents instead of dropping letters', () => {
    expect(deriveWorkEmail('Ömer Çelik')?.email).toBe('ocelik@worldbank.org');
  });

  it('yields nothing for a single name rather than a guess', () => {
    expect(deriveWorkEmail('Madonna')).toBeNull();
    expect(deriveWorkEmail('')).toBeNull();
    expect(deriveWorkEmail('A. B.')).toBeNull();
  });
});

describe('team lead keys', () => {
  it('collapses spelling drift between projects to one key', () => {
    expect(teamLeadKey('Mirodil Khusanov')).toBe(teamLeadKey('Mirodil Xusanov'));
  });

  it('round-trips through the URL slug', () => {
    const key = teamLeadKey('Mohini Kak');
    expect(teamLeadUrlSlug(key)).toBe('mohini-kak');
    expect(teamLeadKeyFromSlug('mohini-kak')).toBe(key);
    expect(teamLeadKeyFromSlug(' Mohini--Kak ')).toBe(key);
  });

  it('splits the feed string in order and drops blanks', () => {
    expect(splitTeamLeadNames('Koji Nishida,Irina Voitekhovitch, ,Jianping Zhao')).toEqual([
      'Koji Nishida',
      'Irina Voitekhovitch',
      'Jianping Zhao',
    ]);
    expect(splitTeamLeadNames(null)).toEqual([]);
  });
});

describe('staff addresses and links', () => {
  it('only accepts the staff domain for a named person', () => {
    expect(isStaffEmail('knishida@worldbank.org')).toBe(true);
    expect(isStaffEmail('koji.nishida@gmail.com')).toBe(false);
    expect(isStaffEmail('x@worldbank.org.evil.com')).toBe(false);
    expect(isStaffEmail('@worldbank.org')).toBe(false);
  });

  it('keeps a Bank page and labels it', () => {
    expect(classifyProfessionalLink('https://www.worldbank.org/en/about/people/k/koji')).toEqual({
      url: 'https://www.worldbank.org/en/about/people/k/koji',
      kind: 'worldbank',
    });
  });

  it('labels a paper in the Bank repository as a publication, not a staff page', () => {
    expect(
      classifyProfessionalLink('https://openknowledge.worldbank.org/entities/publication/abc')
        ?.kind,
    ).toBe('publication');
  });

  it('never stores a data-broker page or an unrelated site', () => {
    expect(classifyProfessionalLink('https://rocketreach.co/koji-nishida')).toBeNull();
    expect(classifyProfessionalLink('https://www.zoominfo.com/p/koji-nishida')).toBeNull();
    expect(classifyProfessionalLink('https://news.example.com/x')).toBeNull();
    expect(classifyProfessionalLink('https://worldbank.org.evil.com/x')).toBeNull();
    expect(classifyProfessionalLink('not a url')).toBeNull();
  });

  it('keeps a LinkedIn profile but not a company page', () => {
    expect(classifyProfessionalLink('https://www.linkedin.com/in/koji')?.kind).toBe('profile');
    expect(classifyProfessionalLink('https://www.linkedin.com/company/x')).toBeNull();
  });
});

describe('companyNameKey', () => {
  it('folds case, whitespace, accents and punctuation', () => {
    expect(companyNameKey('PEARL  CONSTRUCTION LTD')).toBe(
      companyNameKey('Pearl Construction Ltd.'),
    );
    expect(companyNameKey('"SHAXRISABZ YASHIL DIYOR" LLC')).toBe('shaxrisabz yashil diyor llc');
    expect(companyNameKey('Alke İnşaat Sanayi ve Ticaret A.Ş.')).toBe(
      'alke insaat sanayi ve ticaret as',
    );
    expect(companyNameKey('Smith L.L.C.')).toBe(companyNameKey('Smith LLC'));
  });

  it('keeps legal suffixes, so a parent and a local entity stay apart', () => {
    expect(companyNameKey('Pearl Construction Ltd.')).not.toBe(
      companyNameKey('Pearl Construction'),
    );
  });

  it('keeps non-Latin names intact', () => {
    expect(companyNameKey('ООО «Строй-Инвест»')).toBe('ооо строй инвест');
  });

  it('gives a URL slug of lowercase letters and digits joined by hyphens', () => {
    expect(companySlug('Pearl Construction Ltd.')).toBe('pearl-construction-ltd');
    expect(companySlug('ООО «Строй-Инвест» 2')).toBe('ооо-строй-инвест-2');
    expect(companySlug(' .,- ')).toBeNull();
  });
});
