import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { answerPayload, requirementRow } from './__fixtures__/answers.js';
import { extractionEnvelopeSchema } from './answer-envelope.js';
import { normaliseEnvelope } from './normalise.js';
import { mergeTenderRules, readTenderRules } from './tender-rules.js';
import { settleValueBasis } from './value-basis.js';

const JV_QUOTE =
  'Consultants may associate with other firms in the form of a joint venture; all members will be evaluated separately.';
const EOI_QUOTE = 'A firm may submit only one EOI, either individually or as a JV partner.';

const BUKHARA = {
  evidenceQuotes: [JV_QUOTE, ` ${EOI_QUOTE} `, ''],
  selectionMethod: ' QCBS ',
  submissionLanguages: ['EN', 'english', 'en'],
  jvAllowed: true,
  jvEvaluation: 'each_member',
  subconsultantExperienceCounted: false,
  oneEoiPerFirm: true,
  keyExpertsEvaluatedAtShortlist: false,
  ambiguityFlags: ['jv_application_unclear', 'not_a_flag'],
};

describe('readTenderRules', () => {
  it('reads the Bukhara REOI rules, tidying what the model wrote loosely', () => {
    const reading = readTenderRules(BUKHARA);
    expect(reading).toEqual({
      ok: true,
      rules: {
        evidenceQuotes: [JV_QUOTE, EOI_QUOTE],
        selectionMethod: 'QCBS',
        submissionLanguages: ['en'],
        jvAllowed: true,
        jvEvaluation: 'each_member',
        subconsultantExperienceCounted: false,
        oneEoiPerFirm: true,
        keyExpertsEvaluatedAtShortlist: false,
        ambiguityFlags: ['jv_application_unclear'],
      },
    });
  });

  it('reads silence as no rules, and drops rules nobody can find in the text', () => {
    const silent = {
      evidenceQuotes: [],
      selectionMethod: null,
      submissionLanguages: [],
      jvAllowed: null,
      jvEvaluation: null,
      subconsultantExperienceCounted: null,
      oneEoiPerFirm: null,
      keyExpertsEvaluatedAtShortlist: null,
      ambiguityFlags: [],
    };
    expect(readTenderRules(silent)).toEqual({ ok: true, rules: null });
    expect(readTenderRules(null)).toEqual({ ok: true, rules: null });
    expect(readTenderRules({ ...BUKHARA, evidenceQuotes: [] })).toEqual({
      ok: false,
      reason: 'tender rules without a quote',
    });
  });

  it('reads the yes / no / not_stated enum the wire asks for, not_stated as silence', () => {
    const reading = readTenderRules({
      ...BUKHARA,
      jvAllowed: 'yes',
      jvEvaluation: 'not_stated',
      subconsultantExperienceCounted: 'no',
      oneEoiPerFirm: 'not_stated',
      keyExpertsEvaluatedAtShortlist: 'no',
    });
    expect(reading).toMatchObject({
      ok: true,
      rules: {
        jvAllowed: true,
        jvEvaluation: null,
        subconsultantExperienceCounted: false,
        oneEoiPerFirm: null,
        keyExpertsEvaluatedAtShortlist: false,
      },
    });
    const silent = {
      evidenceQuotes: [],
      selectionMethod: null,
      submissionLanguages: [],
      jvAllowed: 'not_stated',
      jvEvaluation: 'not_stated',
      subconsultantExperienceCounted: 'not_stated',
      oneEoiPerFirm: 'not_stated',
      keyExpertsEvaluatedAtShortlist: 'not_stated',
      ambiguityFlags: [],
    };
    expect(readTenderRules(silent)).toEqual({ ok: true, rules: null });
    expect(readTenderRules({ ...BUKHARA, jvAllowed: 'maybe' }).ok).toBe(false);
  });
});

/** One reading's rules, read through the lenient parser as the pipeline reads them. */
function rulesOf(overrides: Readonly<Record<string, string | boolean | null | string[]>>) {
  const reading = readTenderRules({ ...BUKHARA, ambiguityFlags: [], ...overrides });
  if (!reading.ok || reading.rules === null) {
    throw new Error('the fixture states rules');
  }
  return reading.rules;
}

describe('mergeTenderRules', () => {
  it('keeps a rule the readings agree on, in its first spelling, and adds up the rest', () => {
    const body = rulesOf({ jvEvaluation: null });
    const document = rulesOf({
      evidenceQuotes: ['All members are jointly and severally liable.'],
      selectionMethod: 'qcbs',
      submissionLanguages: ['ru'],
      ambiguityFlags: ['jv_application_unclear'],
    });
    const merged = mergeTenderRules([body, null, document]);
    expect(merged).toMatchObject({
      selectionMethod: 'QCBS',
      submissionLanguages: ['en', 'ru'],
      jvAllowed: true,
      // Stated by one reading only: the other's silence is no disagreement.
      jvEvaluation: 'each_member',
      ambiguityFlags: ['jv_application_unclear'],
    });
    expect(merged?.evidenceQuotes).toHaveLength(3);
    expect(mergeTenderRules([null, null])).toBeNull();
  });

  it('leaves a rule the readings state differently unknown, flagged versions_conflict', () => {
    const merged = mergeTenderRules([
      rulesOf({ jvAllowed: true, selectionMethod: 'QCBS' }),
      rulesOf({ jvAllowed: false, selectionMethod: 'QBS' }),
      // A third reading siding with the first does not settle it: someone has to ask.
      rulesOf({ jvAllowed: true, selectionMethod: 'QCBS' }),
    ]);
    expect(merged).toMatchObject({
      jvAllowed: null,
      selectionMethod: null,
      oneEoiPerFirm: true,
      jvEvaluation: 'each_member',
      ambiguityFlags: ['versions_conflict'],
    });
  });

  it('keeps every quote up to the contract cap of sixteen', () => {
    const quotes = Array.from({ length: 20 }, (_, index) => `Rule sentence ${index}.`);
    const merged = mergeTenderRules([
      rulesOf({ evidenceQuotes: quotes.slice(0, 10) }),
      rulesOf({ evidenceQuotes: quotes.slice(10) }),
    ]);
    expect(merged?.evidenceQuotes).toEqual(quotes.slice(0, 16));
  });
});

const consulting: ExpressionNode = {
  kind: 'count',
  entity: 'contracts',
  op: '>=',
  value: 1,
  where: [{ field: 'consulting_value', op: '>=', value: { amount: 5_000_000, currency: 'USD' } }],
};

describe('settleValueBasis', () => {
  it('reads a flagged amount on both bases, and flags an amount left on either', () => {
    const flagged = settleValueBasis(consulting, ['value_basis_unclear']);
    expect(flagged.expression).toMatchObject({ where: [{ field: 'value' }] });
    expect(settleValueBasis(flagged.expression, []).ambiguityFlags).toEqual([
      'value_basis_unclear',
    ]);
  });

  it('takes one named basis as the tender states it', () => {
    expect(settleValueBasis(consulting, ['scope_unclear'])).toEqual({
      expression: consulting,
      ambiguityFlags: ['scope_unclear'],
    });
  });
});

describe('normaliseEnvelope with the M3 fields', () => {
  it('keeps tier, flags and the rules, and lets a row without a tier through', () => {
    const envelope = extractionEnvelopeSchema.parse(
      answerPayload({
        requirements: [
          requirementRow('similar_contracts_count', JV_QUOTE, {
            expression: consulting,
            tier: 'minimum',
            ambiguityFlags: ['value_basis_unclear'],
          }),
          requirementRow('general_experience_years', EOI_QUOTE, { tier: null }),
        ],
        tenderRules: BUKHARA,
      }),
    );
    const output = normaliseEnvelope(envelope, { roleSlugs: [], excludeKeys: new Set() });
    expect(output.rejected).toEqual([]);
    expect(output.requirements[0]).toMatchObject({
      tier: 'minimum',
      ambiguityFlags: ['value_basis_unclear'],
      expression: { where: [{ field: 'value' }] },
    });
    expect(output.requirements[1]?.tier).toBeUndefined();
    expect(output.tenderRules?.oneEoiPerFirm).toBe(true);
  });
});
