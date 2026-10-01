import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { parseCsrnDetail } from './detail-parser.js';
import { COUNTRY_FACET, SECTOR_FACET, parseFacet } from './facet.js';
import { readFormState } from './form-state.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const DETAIL = fixture('detail.html');
const detail = (html = DETAIL) => parseCsrnDetail(parseHtml(html));

describe('parseCsrnDetail', () => {
  it('reads the fields by element id', () => {
    expect(detail()).toMatchObject({
      consultantType: 'Individual',
      selectionMethod: 'Individual Consultant Selection (ICS)',
      packageNo: 'CS-15',
      budgetCurrency: 'USD',
      budgetAmount: '28,500',
      officerEmail: 'sharif.ul.alam@pmt-vanuatu.com',
      countryOfAssignment: ['Vanuatu'],
      statusNote: 'EXTENSION',
      totalInputs: '70 Working Days',
    });
  });

  it('reads the repeating tables', () => {
    const parsed = detail();
    expect(parsed?.agencies.map((agency) => [agency.role, agency.name])).toEqual([
      ['Implementing Agency', 'Ministry of Education and Training'],
      ['Executing Agency', 'Ministry of Finance'],
    ]);
    expect(parsed?.history[0]?.deadline).toBe('29-May-2026');
  });

  it('reads a request-for-proposals profile: engagement, budget type, contract and contacts', () => {
    expect(detail(fixture('rfp-profile.html'))).toMatchObject({
      consultantType: 'Firm',
      selectionMethod: "Simplified Consultants' Qualifications Selection (SCQS)",
      engagementDuration: '10',
      engagementUnit: 'MONTH',
      contractType: 'Lump sum',
      openToNonMemberCountries: false,
      officerName: 'Sameer Khatiwada',
      officerDesignation: 'Principal Public Management Economist',
      inquiriesName: 'Aanchal Garg Karanth',
      inquiriesDesignation: 'Senior Economics Officer',
      inquiriesOrganization: 'Asian Development Bank',
      inquiriesEmail: 'person2@example.org',
    });
    expect(['estimated', 'maximum']).toContain(detail(fixture('rfp-profile.html'))?.budgetType);
  });

  it('reads an individual profile, whose budget type and contract are not stated', () => {
    expect(detail(fixture('ics-profile.html'))).toMatchObject({
      consultantType: 'Individual',
      totalInputs: '160 Working Days',
      budgetAmount: '22,740',
      budgetType: '',
      contractType: '',
      inquiriesName: '',
      openToNonMemberCountries: false,
    });
  });

  it('keeps every line of a multi-country assignment', () => {
    const regional = DETAIL.replace('<pre>Vanuatu</pre>', '<pre>Fiji\nUzbekistan\nVanuatu</pre>');
    expect(detail(regional)?.countryOfAssignment).toEqual(['Fiji', 'Uzbekistan', 'Vanuatu']);
  });

  it('splits a semicolon-separated country list too', () => {
    // Reading only newlines left 23 of 221 notices with "Armenia; Georgia; Regional" in
    // the country column, which matches no filter — hiding four focus-region notices.
    const regional = DETAIL.replace('<pre>Vanuatu</pre>', '<pre>Armenia; Georgia; Regional</pre>');
    expect(detail(regional)?.countryOfAssignment).toEqual(['Armenia', 'Georgia', 'Regional']);
  });

  it('keeps the semicolons of prose containers', () => {
    const prose = DETAIL.replace(
      '<table id="mstCtryOfEligAll__xc_"><tr><td><pre>Same as country of assignment</pre></td></tr></table>',
      '<table id="mtiPossibleContractExtensionText1__xc_"><tr><td>' +
        '<pre>Extensions are possible; they depend on performance.</pre></td></tr></table>',
    );
    expect(detail(prose)?.contractExtensionNote).toEqual([
      'Extensions are possible; they depend on performance.',
    ]);
  });

  it('keeps the tab strip out of the profile text', () => {
    // Left in, "Terms of Reference" appeared in every body, so every notice
    // looked like it references a ToR, including those that attach none.
    const text = detail()?.profileText ?? '';
    expect(text).not.toContain('Cost Estimate');
    expect(text).not.toContain('Selected Profile');
    expect(text).toContain('Individual Consultant Selection');
  });

  it('parses the same tree twice identically: the parser does not mutate its input', () => {
    const page = parseHtml(DETAIL);
    parseCsrnDetail(page);
    expect(parseCsrnDetail(page)?.profileText).toBe(detail()?.profileText);
  });

  it('does not mistake an expired form state for a notice', () => {
    // The CMS answers an expired state with the search page and status 200.
    expect(detail(fixture('not-a-profile.html'))).toBeNull();
  });

  it('accepts a Framework Agreement profile', () => {
    const framework = DETAIL.replace('id="mcConsultantType"', 'id="mcConsultantTypeFa"')
      .replace('id="mcConsultantSource"', 'id="mcConsultantSourceFa"')
      .replace('<span id="mtiPackageNo">CS-15</span>', '')
      .replace('<span id="mstBudgetAmount">28,500</span>', '');
    expect(detail(framework)).toMatchObject({
      consultantType: 'Individual',
      consultantSource: 'National',
      packageNo: '',
      budgetAmount: '',
    });
  });
});

describe('parseFacet', () => {
  const FACET = fixture('country-facet.html');

  it('reads each country, its count, its box and its signed "Go"', () => {
    const options = parseFacet(parseHtml(FACET), COUNTRY_FACET);
    expect(options.map((option) => [option.label, option.count, option.checkbox])).toEqual([
      ['Regional', 73, 'mcbChkCountry_0__32'],
      ['Uzbekistan', 10, 'mcbChkCountry_40__8'],
    ]);
    expect(options[1]?.event).toMatchObject({ event: 'SearchAdvance', evtSrcRowIdx: '40k1' });
  });

  it('does not post an unticked box as ticked', () => {
    // Posting every box "on" ticked every filter at once, which the CMS reads as
    // no filter — a country search returned the whole listing.
    const fields = new Map(readFormState(parseHtml(FACET), 'https://selfservice.adb.org/').fields);
    expect(fields.has('mcbChkType_0__1')).toBe(false);
    expect(fields.has('mcbChkCountry_0__32')).toBe(false);
    expect(fields.get('mcbChkCountry_40__8')).toBe('on');
  });

  it('reads the sector filter the same way', () => {
    const options = parseFacet(parseHtml(fixture('sector-facet.html')), SECTOR_FACET);
    expect(options.map((option) => option.label)).toEqual([
      'Agriculture and natural resources',
      'Education',
      'Energy',
      'Finance',
      'Health and social protection',
      'Industry and trade',
      'Multisector',
      'Public sector management',
      'Transport, and information and communication technology',
      'Water and other Municipal Infrastructure and Services',
      'Uncategorized',
    ]);
    expect(options[0]).toMatchObject({ count: 29, checkbox: 'mcbChkSector_0__273' });
    expect(options[0]?.event).toMatchObject({ event: 'SearchAdvance' });
  });
});
