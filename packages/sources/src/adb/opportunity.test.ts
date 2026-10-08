import { readFileSync } from 'node:fs';

import { opportunityDetailsSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { parseAttachments } from './attachments-parser.js';
import { phonesIn, sameName } from './contacts.js';
import { parseCsrnCost } from './cost-parser.js';
import type { CsrnRecord } from './csrn-reader.js';
import { parseCsrnDataSheet } from './datasheet-parser.js';
import { parseCsrnDetail } from './detail-parser.js';
import { parseCsrnEvaluation } from './evaluation-parser.js';
import { type CsrnRow, parseListingRows } from './listing-parser.js';
import { csrnOpportunity } from './opportunity.js';
import { parseCsrnTor } from './tor-parser.js';

const page = (name: string) =>
  parseHtml(readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8'));
const PORTAL = 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';

function record(prefix: 'rfp' | 'ics'): CsrnRecord {
  const profile = parseCsrnDetail(page(`${prefix}-profile.html`));
  if (profile === null) {
    throw new Error('fixture is not a profile');
  }
  const rfp = prefix === 'rfp';
  return {
    profile,
    tor: parseCsrnTor(page(`${prefix}-tor.html`)),
    cost: parseCsrnCost(page(`${prefix}-cost.html`)),
    dataSheet: rfp ? parseCsrnDataSheet(page('rfp-datasheet.html')) : null,
    evaluation: rfp ? parseCsrnEvaluation(page('rfp-evaluation.html')) : null,
    // An individual CSRN has no Attachments tab; its files hang off the profile.
    attachments: parseAttachments(page(rfp ? 'rfp-attachments.html' : 'ics-profile.html')).map(
      (link) => link.attachment,
    ),
  };
}

function row(): CsrnRow {
  const [first] = parseListingRows(page('listing.html')).rows;
  if (first === undefined) {
    throw new Error('fixture has no rows');
  }
  return first;
}

describe('text the CMS cut at its column width', () => {
  it('ends deliverables and keywords at a whole word, and drops a cut keyword', () => {
    const cut =
      'Technical guidelines for preparing sustainable project development reports considering climate resil';
    expect(cut).toHaveLength(100);
    const base = record('rfp');
    const opportunity = csrnOpportunity(
      row(),
      {
        ...base,
        tor:
          base.tor === null
            ? null
            : {
                ...base.tor,
                tasks: '',
                keywords: `${'Energy; '.repeat(27)}Transport; Corporate P`.padEnd(240, 'x'),
              },
        dataSheet:
          base.dataSheet === null
            ? null
            : { ...base.dataSheet, deliverables: ['Inception Report', cut] },
      },
      [],
      PORTAL,
    );
    expect(opportunity.details?.terms?.outputs).toBe(
      'Inception Report\nTechnical guidelines for preparing sustainable project development reports considering climate…',
    );
    expect(opportunity.details?.terms?.keywords.at(-1)).toBe('Transport');
  });
});

describe('csrnOpportunity for a request for proposals', () => {
  const opportunity = csrnOpportunity(
    row(),
    record('rfp'),
    ['Transport, and information and communication technology'],
    PORTAL,
  );
  const details = opportunity.details;

  it('satisfies the contract it is stored and served under', () => {
    expect(opportunityDetailsSchema.safeParse(details).success).toBe(true);
    expect(opportunity.sectors).toEqual(['transport', 'ict']);
  });

  it('names the correspondence addressee, completed from the contact of the same name', () => {
    expect(details?.submission).toEqual({
      contact: {
        name: 'Aanchal Garg Karanth',
        role: 'Senior Economics Officer',
        organization: 'Asian Development Bank',
        address: null,
        phones: [],
        emails: ['person2@example.org'],
        ccEmails: [],
      },
      format: null,
      language: null,
      clarificationDeadline: '2026-09-23',
      proposalValidity: '2027-01-06',
    });
  });

  it('keeps the cost estimate split and totalled', () => {
    expect(details?.costEstimate).toMatchObject({
      currency: 'USD',
      competitiveSubtotal: 133_600,
      nonCompetitiveSubtotal: 27_000,
      total: 160_600,
    });
    expect(details?.costEstimate?.items.map((item) => item.competitive)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('scores the evaluation in points, with its parts, groups, weights and pass mark', () => {
    const evaluation = details?.evaluation;
    expect(evaluation).toMatchObject({ totalPoints: 1000, passThreshold: 750 });
    expect(
      evaluation?.criteria
        .slice(0, 3)
        .map((line) => [line.label, line.part, line.maxPoints, line.weightPercent]),
    ).toEqual([
      ['Qualifications and Experience of the Consultant', 'firm_experience', 200, 20],
      ['Approach and Methodology', 'approach', 150, 15],
      ['Personnel (as listed in TOR)', 'personnel', 650, 65],
    ]);
    expect(evaluation?.criteria.find((line) => line.label === 'Team Leadership')).toMatchObject({
      part: 'personnel',
      group: 'National Consultants',
      maxPoints: 50,
    });
    expect(evaluation?.criteria.some((line) => line.label === 'TOTAL')).toBe(false);
    expect(evaluation?.personnelWeights).toHaveLength(6);
  });

  it('lists the key positions, the team leader from the table ADB ticks', () => {
    expect(details?.positions[0]).toEqual({
      title: 'Urban Logistics Expert (Team Leader)',
      count: 1,
      personMonths: 2.75,
      inputs: null,
      origin: 'national',
      isTeamLeader: true,
      placeOfAssignment: 'Home Office, Other',
      minimumQualifications: null,
    });
    expect(details?.positions.filter((position) => position.isTeamLeader)).toHaveLength(1);
  });

  it('states engagement, contract, eligibility and the portal to apply through', () => {
    expect(details).toMatchObject({
      engagementMonths: 10,
      contractType: 'Lump sum',
      eligibility: { openToNonMemberCountries: false },
      applyChannel: { kind: 'portal', url: PORTAL, deepLink: false, reference: row().expertise },
    });
    expect(details?.eligibility.personnelCountries).toMatch(/^Any country/u);
  });
});

describe('the portal lookup of a CSRN', () => {
  const channel = (expertise: string) =>
    csrnOpportunity({ ...row(), expertise }, record('rfp'), [], PORTAL).details?.applyChannel;

  it('is the Expertise text the CMS search box looks in, not the title or the number', () => {
    expect(
      channel('economics,  industrial development,' + String.fromCharCode(10) + ' planning'),
    ).toEqual({
      kind: 'portal',
      url: PORTAL,
      deepLink: false,
      reference: 'economics, industrial development, planning',
    });
  });

  it('is nothing to type for a row without expertise, so the reader finds it by title', () => {
    expect(channel('  ')).toMatchObject({ kind: 'portal', reference: null });
  });
});

describe('csrnOpportunity for an individual consultant', () => {
  const details = csrnOpportunity(row(), record('ics'), [], PORTAL).details;

  it('is the one position in prose, with its inputs as printed', () => {
    expect(details?.positions).toEqual([
      expect.objectContaining({
        title: 'National Social Safeguards Specialist',
        inputs: '160 Working Days',
        origin: 'national',
        placeOfAssignment: 'Phnom Penh, Cambodia',
      }),
    ]);
    expect(details?.positions[0]?.minimumQualifications).toMatch(/^A degree in social science/u);
  });

  it('has no evaluation or data sheet to state, and says the contact is the project officer', () => {
    expect(details?.evaluation).toBeNull();
    expect(details?.submission.clarificationDeadline).toBeNull();
    expect(details?.submission.contact?.name).toBe('Kong Somphyvatanak');
    expect(details?.costEstimate?.items.every((item) => item.competitive === null)).toBe(true);
  });
});

describe('contacts', () => {
  it('matches a name printed with and without a middle initial or honorific', () => {
    expect(sameName('Cecile Sarfati', 'Cecile H. Sarfati')).toBe(true);
    expect(sameName('Ms. Ravi Kiran', 'Ravi Kiran')).toBe(true);
    expect(sameName('Md. Sohel Rana', 'Md. Salahuddin')).toBe(false);
    expect(sameName('Rana', 'Sohel Rana')).toBe(false);
  });

  it('reads phone and fax numbers apart', () => {
    expect(phonesIn('Phone: +63 2 8632 4784 Fax: (63-2)741-7961; (63-2)632-6816')).toEqual([
      '+63 2 8632 4784',
      'Fax (63-2)741-7961',
      'Fax (63-2)632-6816',
    ]);
  });
});
