import { describe, expect, it } from 'vitest';

import { ScriptedSearch } from './__fixtures__/search.js';
import { deriveWorkEmailCandidate, lookUpTeamLead, parseTeamLeadAnswer } from './team-lead.js';

describe('the staff address pattern', () => {
  it('is first initial and surname at the staff domain', () => {
    expect(deriveWorkEmailCandidate('Mohini Kak')).toBe('mkak@worldbank.org');
    expect(deriveWorkEmailCandidate('Koji Nishida')).toBe('knishida@worldbank.org');
  });

  it('ignores middle names and particles', () => {
    expect(deriveWorkEmailCandidate('Solene Marie Paule Rougeaux')).toBe('srougeaux@worldbank.org');
    expect(deriveWorkEmailCandidate('Jan van Dijk')).toBe('jdijk@worldbank.org');
  });

  it('yields nothing rather than a guess for a single name', () => {
    expect(deriveWorkEmailCandidate('Madonna')).toBeNull();
    expect(deriveWorkEmailCandidate('')).toBeNull();
  });
});

describe('parsing the answer', () => {
  it('takes a published staff address as verified', () => {
    const profile = parseTeamLeadAnswer(
      'TITLE: Senior Energy Specialist\nUNIT: Energy & Extractives\nEMAIL: knishida@worldbank.org\n',
    );
    expect(profile).toMatchObject({
      title: 'Senior Energy Specialist',
      email: 'knishida@worldbank.org',
      emailSource: 'verified',
      emailConfidence: 0.9,
    });
  });

  it('discards an address off the staff domain — personal contact data is never stored', () => {
    expect(parseTeamLeadAnswer('EMAIL: koji.nishida@gmail.com')).toMatchObject({
      email: null,
      emailSource: null,
    });
  });

  it('keeps Bank pages and publications, drops brokers and unrelated pages', () => {
    const profile = parseTeamLeadAnswer(
      [
        'LINK: https://rocketreach.co/koji-nishida',
        'LINK: https://www.zoominfo.com/p/koji-nishida',
        'LINK: https://news.example.com/x',
        'LINK: https://www.worldbank.org/en/about/people/k/koji',
        'LINK: https://openknowledge.worldbank.org/entities/publication/abc',
        'LINK: https://www.linkedin.com/in/koji',
        'LINK: https://www.linkedin.com/company/acme',
      ].join('\n'),
    );
    expect(profile.links).toEqual([
      { url: 'https://www.worldbank.org/en/about/people/k/koji', kind: 'worldbank' },
      { url: 'https://openknowledge.worldbank.org/entities/publication/abc', kind: 'publication' },
      { url: 'https://www.linkedin.com/in/koji', kind: 'profile' },
    ]);
  });

  it('does not store a model saying it does not know as a value', () => {
    const profile = parseTeamLeadAnswer(
      'TITLE: Senior Health Specialist\nLOCATION: Not specified in the provided search results.\nUNIT: N/A\n',
    );
    expect(profile).toMatchObject({
      title: 'Senior Health Specialist',
      location: null,
      unit: null,
    });
  });

  it('does not store a hedged value as a published fact', () => {
    const profile = parseTeamLeadAnswer(
      'UNIT: Energy (implied by "Senior Energy Specialist" and project focus, though a specific Global Practice name isn\'t explicitly stated on a single page for him.)\nLOCATION: (Not explicitly stated on published World Bank pages)\n',
    );
    expect(profile).toMatchObject({ unit: null, location: null });
  });

  it('never takes a sentence for a job title, but keeps an acronym bracket', () => {
    expect(
      parseTeamLeadAnswer(`TITLE: He is currently working as ${'a specialist '.repeat(12)}`).title,
    ).toBeNull();
    expect(
      parseTeamLeadAnswer('UNIT: Finance, Competitiveness & Innovation Global Practice (FCI)').unit,
    ).toBe('Finance, Competitiveness & Innovation Global Practice (FCI)');
  });

  it('lets a summary be prose and yields nothing for an unidentified person', () => {
    expect(
      parseTeamLeadAnswer('SUMMARY: Works on social protection in Central Asia.').summary,
    ).toBe('Works on social protection in Central Asia.');
    expect(parseTeamLeadAnswer('NONE')).toMatchObject({
      title: null,
      unit: null,
      email: null,
      links: [],
    });
  });
});

describe('looking a team lead up', () => {
  it('returns the derived candidate without a provider, marked as not checked', async () => {
    const lookup = await lookUpTeamLead(null, { name: 'Mohini Kak' });
    expect(lookup.status).toBe('skipped');
    expect(lookup.profile).toMatchObject({
      email: 'mkak@worldbank.org',
      emailSource: 'pattern',
      source: 'name_pattern',
    });
    expect(lookup.profile.emailConfidence).toBeLessThan(0.8);
  });

  it('lets a published address supersede the derived one', async () => {
    const search = new ScriptedSearch([
      'TITLE: Senior Energy Specialist\nEMAIL: knishida2@worldbank.org',
    ]);
    const lookup = await lookUpTeamLead(search, {
      name: 'Koji Nishida',
      country: 'Tajikistan',
      project: 'Rogun',
    });
    expect(lookup).toMatchObject({
      status: 'checked',
      profile: { email: 'knishida2@worldbank.org', emailSource: 'verified' },
    });
    expect(search.requests[0]?.prompt).toContain('Country of the project: Tajikistan');
  });

  it('fills in the derived address when nothing was published', async () => {
    const lookup = await lookUpTeamLead(new ScriptedSearch(['TITLE: Senior Energy Specialist']), {
      name: 'Koji Nishida',
    });
    expect(lookup.profile).toMatchObject({
      title: 'Senior Energy Specialist',
      email: 'knishida@worldbank.org',
      emailSource: 'pattern',
    });
  });

  it('degrades on a failed search instead of throwing, and asks to retry', async () => {
    const lookup = await lookUpTeamLead(new ScriptedSearch([{ failure: 'rate_limited' }]), {
      name: 'Koji Nishida',
    });
    expect(lookup).toMatchObject({
      status: 'skipped',
      reason: 'rate_limited',
      profile: { email: 'knishida@worldbank.org' },
    });
  });
});
