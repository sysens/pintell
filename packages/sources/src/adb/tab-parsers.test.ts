import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { parseCsrnCost } from './cost-parser.js';
import { parseCsrnDataSheet } from './datasheet-parser.js';
import { parseCsrnEvaluation } from './evaluation-parser.js';
import { parseCsrnTor } from './tor-parser.js';

const page = (name: string) =>
  parseHtml(readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8'));

describe('parseCsrnTor', () => {
  it('reads a firm assignment: positions per table and where the team leader comes from', () => {
    const tor = parseCsrnTor(page('rfp-tor.html'));
    expect(tor?.positions).toHaveLength(9);
    expect(tor?.positions[0]).toEqual({
      origin: 'national',
      title: 'Urban Logistics Expert (Team Leader)',
      personMonths: '2.75',
      place: 'Home Office, Other',
    });
    expect(tor?.teamLeaderFrom).toEqual(['national']);
    expect(tor?.objective.length).toBeGreaterThan(200);
    expect(tor?.objective).not.toContain('Objective and Purpose of the Assignment');
  });

  it('reads an individual assignment: its prose, experience and places of assignment', () => {
    expect(parseCsrnTor(page('ics-tor.html'))).toMatchObject({
      expertise: 'Social safeguards',
      expertiseGroup: 'Social & Political Science',
      keywords: 'Social safeguards',
      objective: 'To implement social safeguards policies and procedures',
      minimumGeneralExperienceYears: '5',
      minimumSpecificExperienceYears: '5',
      positions: [],
      places: [{ place: 'Phnom Penh, Cambodia', days: '160' }],
    });
    const tor = parseCsrnTor(page('ics-tor.html'));
    expect(tor?.minimumQualifications).toMatch(/^A degree in social science/u);
    expect(tor?.tasks).toContain('Inception Report and Workplan');
  });

  it('refuses a page that is no ToR tab', () => {
    expect(parseCsrnTor(page('rfp-cost.html'))).toBeNull();
  });
});

describe('parseCsrnCost', () => {
  it('splits competitive from non-competitive items and keeps the subtotals', () => {
    const cost = parseCsrnCost(page('rfp-cost.html'));
    expect(cost).toMatchObject({
      currency: 'USD',
      competitiveSubtotal: '133,600',
      nonCompetitiveSubtotal: '27,000',
      total: '160,600',
    });
    expect(cost?.items.map((item) => [item.label, item.amount, item.competitive])).toEqual([
      ['Remuneration and Other Expenses', '133,600', true],
      ['Provisional Sums', '23,000', false],
      ['Contingency', '4,000', false],
    ]);
    // The note under the label is its description, not part of the label.
    expect(cost?.items[0]?.description).toMatch(/^All activities and inputs in the TOR/u);
  });

  it('reads the individual table, which does not split the two', () => {
    const cost = parseCsrnCost(page('ics-cost.html'));
    expect(cost?.items.map((item) => [item.label, item.amount, item.competitive])).toEqual([
      ['Remuneration and Other Expenses', '21,600', null],
      ['Contingency', '1,140', null],
    ]);
    expect(cost?.total).toBe('22,740');
  });
});

describe('parseCsrnDataSheet', () => {
  it('reads the terms a proposal is held to, and who to write to', () => {
    const sheet = parseCsrnDataSheet(page('rfp-datasheet.html'));
    expect(sheet).toMatchObject({
      correspondenceName: 'Aanchal Garg Karanth',
      clarificationDeadline: '23-Sep-2026',
      proposalValidity: '06-Jan-2027 04:00 PM Manila local time',
      contractType: 'Lump sum',
      maximumBudget: 'USD 160,600',
      minimumTechnicalScore: '750',
    });
    expect(sheet?.executingAgencyContact).toMatchObject({
      name: 'Ms. Ravi Kiran',
      email: 'Email: person1@example.org',
    });
    expect(sheet?.eligibleCountriesForPersonnel).toMatch(/^Any country/u);
    expect(sheet?.deliverables.length).toBeGreaterThan(0);
  });

  it('refuses a page that is no data sheet', () => {
    expect(parseCsrnDataSheet(page('rfp-cost.html'))).toBeNull();
  });
});

describe('parseCsrnEvaluation', () => {
  it('reads sections, groups and their lines in one order, with their points', () => {
    const evaluation = parseCsrnEvaluation(page('rfp-evaluation.html'));
    expect(evaluation?.rows.slice(0, 6)).toEqual([
      { level: 'section', label: 'Qualifications and Experience of the Consultant', points: '200' },
      { level: 'section', label: 'Approach and Methodology', points: '150' },
      { level: 'section', label: 'Personnel (as listed in TOR)', points: '650' },
      { level: 'group', label: 'International Consultants', points: '0' },
      { level: 'group', label: 'National Consultants', points: '650' },
      { level: 'item', label: 'Team Leadership', points: '50' },
    ]);
    expect(evaluation?.rows.at(-1)).toEqual({ level: 'section', label: 'TOTAL', points: '1000' });
  });

  it('reads the personnel sheet weights per origin', () => {
    const weights = parseCsrnEvaluation(page('rfp-evaluation.html'))?.personnelWeights;
    expect(weights).toHaveLength(6);
    expect(weights?.[0]).toMatchObject({
      origin: 'international',
      aspect: 'general_qualifications',
      label: 'General Qualifications',
    });
    expect(weights?.at(-1)).toMatchObject({
      origin: 'national',
      aspect: 'organization_experience',
    });
  });
});
