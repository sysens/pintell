import type { TenderRulesDraft, VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { combineMemberGates } from './combine.js';
import { countryCode } from './countries.js';
import { type CardCriterion, decisionCard } from './decision.js';
import { type GateInput, systemGates } from './gates.js';

const NOW = new Date('2026-10-06T09:00:00Z');

const navoiy: VendorCapability = {
  scalars: {
    country_of_incorporation: "O'zbekiston",
    working_languages: ['uz', 'ru', 'en'],
    not_debarred: true,
  },
  collections: {
    registrations: [
      {
        system: 'ADB_CMS',
        status: 'active',
        registration_id: 'CMS-55120',
        evidence_ids: ['doc-cms'],
        checked_at: '2026-09-20',
      },
    ],
  },
  evidence: { country_of_incorporation: ['doc-registration'] },
};

const withScalars = (scalars: VendorCapability['scalars']): VendorCapability => ({
  ...navoiy,
  scalars: { ...navoiy.scalars, ...scalars },
});

const bukharaRules: TenderRulesDraft = {
  selectionMethod: 'QCBS',
  submissionLanguages: ['en'],
  jvAllowed: true,
  jvEvaluation: 'each_member',
  subconsultantExperienceCounted: false,
  oneEoiPerFirm: true,
  keyExpertsEvaluatedAtShortlist: false,
  ambiguityFlags: ['jv_application_unclear'],
  evidenceQuotes: ['All members will be evaluated separately.'],
};

const input = (overrides: Partial<GateInput> = {}): GateInput => ({
  bank: 'aiib',
  deadlineAt: new Date('2026-10-18T11:00:00Z'),
  now: NOW,
  capability: navoiy,
  bidderKind: 'firm',
  tenderRules: bukharaRules,
  ...overrides,
});

const verdicts = (overrides: Partial<GateInput> = {}) =>
  Object.fromEntries(systemGates(input(overrides)).map((gate) => [gate.kind, gate.verdict]));

describe('countryCode', () => {
  it('reads a country however the firm spells it', () => {
    for (const spelling of ['Uzbekistan', "O'zbekiston", 'Oʻzbekiston', 'Узбекистан', 'uz']) {
      expect(countryCode(spelling), spelling).toBe('UZ');
    }
    expect(countryCode('Kyrgyz Republic')).toBe('KG');
    expect(countryCode('Atlantis')).toBeNull();
  });
});

describe('systemGates', () => {
  it('passes the Bukhara gates the card shows, and holds the JV rule open', () => {
    expect(verdicts()).toEqual({
      deadline: 'satisfied',
      eligibility: 'satisfied',
      language: 'satisfied',
      debarment: 'satisfied',
      jv_rules: 'unknown',
    });
  });

  it('asks for the ADB CMS account and closes a tender past its deadline', () => {
    const late = verdicts({ bank: 'adb', deadlineAt: new Date('2026-10-01T00:00:00Z') });
    expect(late).toMatchObject({ deadline: 'failed', registration: 'satisfied' });
    const unregistered = systemGates(
      input({ bank: 'adb', capability: { ...navoiy, collections: {} } }),
    ).find((gate) => gate.kind === 'registration');
    expect(unregistered).toMatchObject({ verdict: 'unknown', reason: 'not_registered' });
  });

  it('never passes on a claim, and never refuses a country it cannot place', () => {
    const claimed = systemGates(input({ capability: { ...navoiy, evidence: {} } }));
    expect(claimed.find((gate) => gate.kind === 'eligibility')).toMatchObject({
      verdict: 'unknown',
      reason: 'country_unverified',
    });
    const atlantis = withScalars({ country_of_incorporation: 'Atlantis' });
    expect(verdicts({ capability: atlantis }).eligibility).toBe('unknown');
    // A member whose access the bank suspended is the firm's to check.
    const russia = withScalars({ country_of_incorporation: 'Russia' });
    expect(verdicts({ bank: 'ebrd', capability: russia }).eligibility).toBe('unknown');
  });

  it('backs the declaration with a recent clean screening, and asks about a close name', () => {
    const debarment = (screening: GateInput['screening']) =>
      systemGates(input({ screening })).find((gate) => gate.kind === 'debarment');
    const recent = new Date('2026-10-04T00:00:00Z');
    expect(debarment({ result: 'no_match', checkedAt: recent })?.reason).toBe('screened_clear');
    const old = new Date('2026-09-01T00:00:00Z');
    expect(debarment({ result: 'no_match', checkedAt: old })?.reason).toBe('declared_clear');
    // A fuzzy match is never a finding: the gate waits for a person, it does not fail.
    expect(debarment({ result: 'possible_match', checkedAt: recent })).toMatchObject({
      verdict: 'unknown',
      reason: 'possible_sanction_match',
    });
  });

  it('takes a typed account id for a claim until its certificate is attached', () => {
    const [cms] = navoiy.collections.registrations ?? [];
    const typed = { ...navoiy, collections: { registrations: [{ ...cms, evidence_ids: [] }] } };
    const registration = systemGates(input({ bank: 'adb', capability: typed })).find(
      (gate) => gate.kind === 'registration',
    );
    expect(registration).toMatchObject({ verdict: 'unknown', reason: 'registration_unverified' });
  });

  it('fails a language the firm declares it does not work in', () => {
    const russianOnly = withScalars({ working_languages: ['ru'] });
    expect(verdicts({ capability: russianOnly }).language).toBe('failed');
  });

  it('keeps a firm out of a selection of individual consultants, and the reverse', () => {
    const kind = (overrides: Partial<GateInput>) =>
      systemGates(input(overrides)).find((gate) => gate.kind === 'bidder_kind');
    expect(kind({ audience: 'individual' })).toMatchObject({
      verdict: 'failed',
      reason: 'individuals_only',
    });
    expect(kind({ audience: 'firm', bidderKind: 'individual' })?.reason).toBe('firms_only');
    expect(kind({ audience: 'firm' })?.verdict).toBe('satisfied');
    expect(kind({ audience: null })).toBeUndefined();
    const card = decisionCard({
      gates: systemGates(input({ audience: 'individual' })),
      criteria: [],
      tenderRules: null,
    });
    expect(card.recommendation).toBe('do_not_submit');
  });

  it('asks an individual consultant nothing about incorporation', () => {
    const kinds = Object.keys(verdicts({ bank: 'adb', bidderKind: 'individual' }));
    expect(kinds).not.toContain('eligibility');
    expect(kinds).not.toContain('registration');
  });
});

const criterion = (id: string, overrides: Partial<CardCriterion> = {}): CardCriterion => ({
  id,
  tier: 'minimum',
  isMandatory: true,
  verdict: 'satisfied',
  unknownReason: null,
  ...overrides,
});

const advice = (gates: GateInput, criteria: CardCriterion[]) =>
  decisionCard({ gates: systemGates(gates), criteria, tenderRules: gates.tenderRules })
    .recommendation;

describe('decisionCard', () => {
  it('advises a JV for the Bukhara example: 1 of 4 minimum criteria met', () => {
    const card = decisionCard({
      gates: systemGates(input()),
      criteria: [
        criterion('c3', { verdict: 'failed' }),
        criterion('c4', { verdict: 'unknown', unknownReason: 'unverified_evidence' }),
        criterion('c5', { verdict: 'failed' }),
        criterion('c6'),
        criterion('g7', { tier: 'graded', isMandatory: false, verdict: 'unknown' }),
      ],
      tenderRules: bukharaRules,
    });
    expect(card.minimum).toEqual({ satisfied: 1, failed: 2, unknown: 1, total: 4 });
    expect(card.graded.total).toBe(1);
    expect(card.recommendation).toBe('consider_jv');
    expect(card.gaps).toEqual(['c3', 'c5']);
    expect(card.needsEvidence).toEqual(['c4']);
  });

  it('says submit only when every gate and minimum is met, whatever the JV rule', () => {
    expect(advice(input(), [criterion('c6')])).toBe('submit');
    const open = criterion('c9', { verdict: 'unknown', unknownReason: 'ambiguous_criterion' });
    expect(advice(input(), [open])).toBe('clarify');
    const missing = criterion('c8', { verdict: 'unknown', unknownReason: 'missing_value' });
    expect(advice(input(), [open, missing])).toBe('complete_profile');
  });

  it('asks the client, not the profile, about a country no list places', () => {
    const atlantis = input({ capability: withScalars({ country_of_incorporation: 'Atlantis' }) });
    expect(advice(atlantis, [criterion('c6')])).toBe('clarify');
  });

  it('keeps a firm out on a failed gate, or closed after the deadline', () => {
    expect(advice(input({ deadlineAt: new Date('2026-01-01T00:00:00Z') }), [])).toBe('closed');
    const debarred = withScalars({ not_debarred: false });
    expect(advice(input({ capability: debarred }), [])).toBe('do_not_submit');
    const noJv = input({ tenderRules: { ...bukharaRules, jvAllowed: false } });
    expect(advice(noJv, [criterion('c3', { verdict: 'failed' })])).toBe('do_not_submit');
  });
});

describe('combineMemberGates', () => {
  const gatesOf = (capability: VendorCapability) => systemGates(input({ capability }));

  it('lets one debarred member disqualify the joint venture', () => {
    const partner = withScalars({ not_debarred: false });
    const combined = combineMemberGates([gatesOf(navoiy), gatesOf(partner)]);
    expect(combined.find((gate) => gate.kind === 'debarment')?.verdict).toBe('failed');
  });

  it('needs only one member who writes the EOI’s language', () => {
    const russianOnly = withScalars({ working_languages: ['ru'] });
    const combined = combineMemberGates([gatesOf(russianOnly), gatesOf(navoiy)]);
    expect(combined.find((gate) => gate.kind === 'language')?.verdict).toBe('satisfied');
    expect(combined.map((gate) => gate.kind)).toEqual(gatesOf(navoiy).map((gate) => gate.kind));
  });
});
