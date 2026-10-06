import type { ExpressionNode, RecordFilter, VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { bidOf, singleBid } from './bid.js';
import type { EvaluationContext } from './evaluate.js';
import { evaluateRequirement, type EvaluableRequirement } from './requirement.js';

/**
 * M3 Notes, "Worked example: Buxoro REOI va fiktiv profil": the decision card
 * the document derives by hand, reproduced by the engine. The four minimum
 * criteria of the Bukhara water supply REOI (AIIB, QCBS, 2022), a firm with
 * two projects that look qualifying and are not, and a partner for the JV.
 */
const usd = (amount: number) => ({ amount, currency: 'USD' });
const M3: EvaluationContext = {
  fx: null,
  requireEvidence: true,
  strictValueBasis: true,
  referenceYear: 2022,
};

const navoiy: VendorCapability = {
  scalars: { country_of_incorporation: 'Uzbekistan', date_established: '2009-04-12' },
  collections: {
    contracts: [
      {
        title: 'Samarkand WSS supervision (a-001)',
        firm_role: 'sole_consultant',
        consulting_value: usd(3_200_000),
        project_value: usd(180_000_000),
        completed_year: 2022,
        funded_by_ifi: true,
        funders: ['ADB'],
        sector: 'water_sanitation',
        subsectors: ['water_supply'],
        services: ['construction_supervision'],
        evidence_ids: ['d-a001'],
      },
      {
        title: 'Water supply and sewerage, World Bank (a-007)',
        firm_role: 'jv_member',
        consulting_value: usd(6_500_000),
        completed_year: 2024,
        funded_by_ifi: true,
        funders: ['WB'],
        sector: 'water_sanitation',
        subsectors: ['water_supply', 'sewerage'],
        services: ['construction_supervision'],
        evidence_ids: ['d-a007'],
      },
    ],
    turnover: [2022, 2023, 2024].map((year, index) => ({
      year,
      total: usd([1_600_000, 1_900_000, 2_100_000][index] ?? 0),
      audited: true,
      evidence_ids: [`d-t${String(year)}`],
    })),
  },
  evidence: { date_established: ['d-registration'] },
};

const partner: VendorCapability = {
  scalars: {},
  collections: {
    contracts: [
      {
        firm_role: 'jv_lead',
        consulting_value: usd(12_000_000),
        project_value: usd(150_000_000),
        completed_year: 2021,
        funded_by_ifi: true,
        sector: 'water_sanitation',
        services: ['project_management', 'construction_supervision'],
        evidence_ids: ['p-1'],
      },
    ],
    turnover: [{ year: 2021, total: usd(40_000_000), evidence_ids: ['p-2'] }],
  },
};

const water: RecordFilter = { field: 'sector', op: '==', value: 'water_sanitation' };
const since2016: RecordFilter = { field: 'completed_year', op: '>=', value: 2016 };
const contracts = (where: RecordFilter[]): ExpressionNode => ({
  kind: 'exists',
  entity: 'contracts',
  where,
});

const criterion = (key: string, expression: ExpressionNode): EvaluableRequirement => ({
  key,
  expression,
  appliesTo: 'single',
  isMandatory: true,
});

/** c3: ≥1 water project as lead, consulting budget ≥ $5M, since 2016. */
const c3 = criterion(
  'similar_contracts_count',
  contracts([
    { field: 'lead', op: '==', value: true },
    { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
    since2016,
    water,
  ]),
);
/** c4: project management experience in water, consulting budget ≥ $5M, since 2016. */
const c4 = criterion(
  'specific_experience',
  contracts([
    { field: 'services', op: '==', value: 'project_management' },
    { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
    since2016,
    water,
  ]),
);
/** c5: annual turnover ≥ $5M in any year since 2016. */
const c5 = criterion('annual_turnover_avg', {
  kind: 'exists',
  entity: 'turnover',
  where: [
    { field: 'year', op: '>=', value: 2016 },
    { field: 'total', op: '>=', value: usd(5_000_000) },
  ],
});
/** c6: ≥1 IFI-financed water project whose total cost is ≥ $100M. */
const c6 = criterion(
  'specific_experience',
  contracts([
    { field: 'funded_by_ifi', op: '==', value: true },
    { field: 'project_value', op: '>=', value: usd(100_000_000) },
    water,
  ]),
);

const verdicts = (capabilities: readonly EvaluableRequirement[], bid = singleBid(navoiy)) =>
  capabilities.map((requirement) => evaluateRequirement(requirement, bid, M3).verdict);

describe('the M3 worked example', () => {
  it('reaches the decision card of the document: 1 of 4 minimum criteria met, 1 open', () => {
    expect(verdicts([c3, c4, c5, c6])).toEqual(['failed', 'unknown', 'failed', 'satisfied']);
  });

  it('fails c3 on the role and the contract value, not on the sector', () => {
    // a-001 leads but at $3.2M; a-007 is $6.5M but as a JV member.
    expect(evaluateRequirement(c3, singleBid(navoiy), M3).verdict).toBe('failed');
  });

  it('keeps the project total and the consulting contract apart', () => {
    const anyBasis = criterion(
      'similar_contracts_count',
      contracts([{ field: 'value', op: '>=', value: usd(5_000_000) }, since2016]),
    );
    const onlyA001 = singleBid({
      ...navoiy,
      collections: { contracts: navoiy.collections.contracts?.slice(0, 1) ?? [] },
    });
    const result = evaluateRequirement(anyBasis, onlyA001, M3);
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('value_basis_unclear');
  });

  it('passes every criterion with the partner if the REOI combines members, and not if it does not', () => {
    const jv = bidOf([
      { name: 'Navoiy Muhandislik', capability: navoiy, isLead: true },
      { name: 'Fiktiv Water Consult GmbH', capability: partner },
    ]);
    const combined = [c3, c4, c5, c6].map((requirement) => ({
      ...requirement,
      appliesTo: 'jv_combined' as const,
    }));
    const each = [c3, c5].map((requirement) => ({
      ...requirement,
      appliesTo: 'jv_each' as const,
    }));
    expect(verdicts(combined, jv)).toEqual(['satisfied', 'satisfied', 'satisfied', 'satisfied']);
    expect(verdicts(each, jv)).toEqual(['failed', 'failed']);
  });

  it('never passes on a claim: the same project without its documents leaves c6 open', () => {
    const [a001] = navoiy.collections.contracts ?? [];
    const claimed = singleBid({
      ...navoiy,
      collections: { contracts: [{ ...a001, evidence_ids: [] }] },
    });
    const result = evaluateRequirement(c6, claimed, M3);
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('unverified_evidence');
  });

  it('derives years in operation and the three-year average turnover from the profile', () => {
    const years = criterion('general_experience_years', {
      kind: 'scalar',
      key: 'general_experience_years',
      op: '>=',
      value: 10,
    });
    const average = criterion('annual_turnover_avg', {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: usd(1_800_000),
    });
    expect(evaluateRequirement(years, singleBid(navoiy), M3).verdict).toBe('satisfied');
    const later = { ...M3, referenceYear: 2025 };
    expect(evaluateRequirement(average, singleBid(navoiy), later).verdict).toBe('satisfied');
    // 2022 has no complete prior three years on the profile: not averaged over fewer.
    expect(evaluateRequirement(average, singleBid(navoiy), M3).unknownReason).toBe('missing_value');
  });

  it('leaves a criterion the REOI itself leaves open undecided, whatever the profile', () => {
    const result = evaluateRequirement(
      { ...c6, ambiguityFlags: ['scope_unclear'] },
      singleBid(navoiy),
      M3,
    );
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('ambiguous_criterion');
  });

  it('decides what a flag cannot change: a JV rule for a firm alone, a basis the engine reads', () => {
    const alone = evaluateRequirement(
      { ...c6, ambiguityFlags: ['jv_application_unclear', 'value_basis_unclear'] },
      singleBid(navoiy),
      M3,
    );
    expect(alone.verdict).toBe('satisfied');
    const jvBid = bidOf([
      { name: 'Navoiy Muhandislik', capability: navoiy, isLead: true },
      { name: 'Fiktiv Water Consult GmbH', capability: partner },
    ]);
    const jv = evaluateRequirement(
      { ...c6, appliesTo: 'jv_each', ambiguityFlags: ['jv_application_unclear'] },
      jvBid,
      M3,
    );
    expect(jv.unknownReason).toBe('ambiguous_criterion');
  });
});
