import { describe, expect, it } from 'vitest';

import {
  applyChannelSchema,
  type OpportunityDetails,
  opportunityDetailsSchema,
} from './details.js';

const details: OpportunityDetails = {
  submission: {
    contact: {
      name: 'A. Officer',
      role: 'Associate Operations Officer',
      organization: 'Asian Development Bank',
      address: '6 ADB Avenue, Mandaluyong',
      phones: ['+63 2 8632 4444'],
      emails: ['officer@example.org'],
      ccEmails: [],
    },
    format: null,
    language: null,
    clarificationDeadline: '2026-10-05',
    proposalValidity: '2027-01-13',
  },
  costEstimate: {
    currency: 'usd',
    items: [
      { label: 'Remuneration', description: null, amount: 109_868, competitive: true },
      { label: 'Contingency', description: null, amount: 10_000, competitive: false },
    ],
    competitiveSubtotal: 109_868,
    nonCompetitiveSubtotal: 10_000,
    total: 119_868,
    budgetType: 'maximum',
  },
  evaluation: {
    criteria: [
      {
        label: 'Approach and Methodology',
        part: 'approach',
        group: null,
        maxPoints: 150,
        weightPercent: 15,
        passThreshold: null,
        evidenceRequired: null,
      },
    ],
    totalPoints: 1000,
    passThreshold: 800,
    personnelWeights: [
      {
        origin: 'international',
        aspect: 'project_experience',
        label: 'Project-related Experience',
        weightPercent: 70,
      },
    ],
  },
  positions: [
    {
      title: 'Team Leader',
      count: 1,
      personMonths: 0.95,
      inputs: null,
      origin: 'international',
      isTeamLeader: true,
      placeOfAssignment: 'Home Office',
      minimumQualifications: null,
    },
  ],
  applyChannel: {
    kind: 'portal',
    url: 'https://portal.example.org/',
    deepLink: false,
    reference: 'CSRN 1',
  },
  engagementMonths: 8,
  contractType: 'Lump sum',
  eligibility: { openToNonMemberCountries: false, personnelCountries: null, nationalCountries: [] },
  terms: null,
};

describe('opportunity details', () => {
  it('round-trips a full record and normalises the currency code', () => {
    const parsed = opportunityDetailsSchema.parse(details);
    expect(parsed.costEstimate?.currency).toBe('USD');
    expect(parsed.positions[0]?.isTeamLeader).toBe(true);
  });

  it('refuses a negative amount and an out-of-range weight', () => {
    const negative = {
      ...details,
      costEstimate: { ...details.costEstimate, total: -1 },
    };
    expect(opportunityDetailsSchema.safeParse(negative).success).toBe(false);
    const overweight = {
      ...details,
      evaluation: {
        ...details.evaluation,
        personnelWeights: [
          { origin: 'national', aspect: 'general_qualifications', label: 'x', weightPercent: 120 },
        ],
      },
    };
    expect(opportunityDetailsSchema.safeParse(overweight).success).toBe(false);
  });

  it('keeps the apply channel a tagged union with a safe portal URL', () => {
    expect(applyChannelSchema.parse({ kind: 'none' }).kind).toBe('none');
    expect(
      applyChannelSchema.safeParse({
        kind: 'portal',
        url: 'javascript:alert(1)',
        deepLink: true,
        reference: null,
      }).success,
    ).toBe(false);
    expect(applyChannelSchema.safeParse({ kind: 'email' }).success).toBe(false);
  });
});
