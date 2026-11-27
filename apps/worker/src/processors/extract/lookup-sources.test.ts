import type { JsonValue } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { hit, refused } from './__fixtures__/lookup.js';
import {
  companyDomain,
  employerProfileUrl,
  onDomain,
  searchResults,
  standingOf,
} from './lookup-sources.js';

describe('standingOf', () => {
  it('knows a funder`s, the employer`s and a government`s own page by its address', () => {
    expect(standingOf('https://ecepp.ebrd.com/delta/viewNotice.html?id=1', null)).toBe('funder');
    expect(standingOf('https://projects.worldbank.org/en/projects/P1', null)).toBe('funder');
    expect(standingOf('https://www.consult.example/portfolio/r34', 'consult.example')).toBe(
      'consultant',
    );
    expect(standingOf('https://www.midr.gov.md/noutati/r34', null)).toBe('client');
    expect(standingOf('https://www.transportation.gov/briefing', null)).toBe('client');
    expect(standingOf('https://www.economie.gouv.fr/a', null)).toBe('client');
  });

  it('claims nothing of any other page, the press and look-alike names included', () => {
    for (const url of [
      'https://news.example/r34',
      'https://roads.example/r34',
      // Not the bank's site, and not the employer's.
      'https://notebrd.com/a',
      'https://ebrd.com.evil.example/a',
      'https://myconsult.example/a',
      'https://governance.example/a',
      'not a url',
    ]) {
      expect(standingOf(url, 'consult.example'), url).toBeNull();
    }
  });
});

describe('the present employer', () => {
  it('is the company page the profile links, at its head or on its first position', () => {
    expect(
      employerProfileUrl({ companyLinkedinUrl: 'https://www.linkedin.com/company/consult-jv/' }),
    ).toBe('https://www.linkedin.com/company/consult-jv/');
    expect(
      employerProfileUrl({
        experiences: [
          { company: { url: 'https://www.linkedin.com/company/consult-jv/', name: 'Consult JV' } },
          { company: { url: 'https://www.linkedin.com/company/old-firm/' } },
        ],
      }),
    ).toBe('https://www.linkedin.com/company/consult-jv/');
    expect(
      employerProfileUrl({ currentPosition: { url: 'https://linkedin.com/company/consult-jv' } }),
    ).toBe('https://linkedin.com/company/consult-jv');
  });

  it('is unknown where the profile links no company page: a name alone finds namesakes', () => {
    const unlinked: JsonValue[] = [
      null,
      {},
      { companyName: 'Consult JV' },
      { companyLinkedinUrl: 'N/A' },
    ];
    for (const raw of unlinked) {
      expect(employerProfileUrl(raw)).toBeNull();
    }
    expect(
      employerProfileUrl({ companyLinkedinUrl: 'https://www.linkedin.com/in/someone' }),
    ).toBeNull();
  });

  it('has the domain a company lookup answers with, bare', () => {
    expect(companyDomain(hit({ domain: 'Consult.Example' }))).toBe('consult.example');
    expect(companyDomain(hit({ website: 'https://www.consult.example/about' }))).toBe(
      'consult.example',
    );
    expect(companyDomain(hit({ name: 'Consult JV' }))).toBeNull();
    expect(companyDomain(hit({ domain: 'not a domain' }))).toBeNull();
    expect(companyDomain(refused)).toBeNull();
  });

  it('holds an address when the address is on its domain or a name under it', () => {
    expect(onDomain('t.expert@consult.example', 'consult.example')).toBe(true);
    expect(onDomain('t.expert@MD.Consult.Example', 'consult.example')).toBe(true);
    expect(onDomain('t.expert@oldfirm.example', 'consult.example')).toBe(false);
    expect(onDomain('t.expert@notconsult.example', 'consult.example')).toBe(false);
  });
});

describe('searchResults', () => {
  it('keeps the pages that came with a link and something to read, with whose and how old they are', () => {
    const result = hit({
      results: [
        {
          title: 'Supervision of R34',
          url: 'https://consult.example/r34',
          highlights: ['One.', 'Two.'],
        },
        {
          title: 'Snippet page',
          url: 'https://agency.example/a',
          snippet: 'Completed by 2027.',
          publishedDate: '2026-06-26T00:00:00.000Z',
        },
        { title: 'No text', url: 'https://agency.example/b', highlights: [] },
        { title: 'No link', url: 'javascript:alert(1)', snippet: 'x' },
        'noise',
      ],
    });
    expect(searchResults(result, 'consult.example')).toEqual([
      {
        title: 'Supervision of R34',
        url: 'https://consult.example/r34',
        text: 'One.\nTwo.',
        published: null,
        standing: 'consultant',
      },
      {
        title: 'Snippet page',
        url: 'https://agency.example/a',
        text: 'Completed by 2027.',
        published: '2026-06-26',
        standing: null,
      },
    ]);
    expect(searchResults(hit({}), null)).toEqual([]);
    expect(searchResults(refused, null)).toEqual([]);
  });
});
