import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { answerPayload, requirementRow } from './__fixtures__/answers.js';
import { extractionEnvelopeSchema, normaliseEnvelope } from './normalise.js';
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

  it('merges readings: the first statement of a rule wins, quotes and flags add up', () => {
    const body = readTenderRules({ ...BUKHARA, jvEvaluation: null, ambiguityFlags: [] });
    const document = readTenderRules({
      ...BUKHARA,
      evidenceQuotes: ['All members are jointly and severally liable.'],
      selectionMethod: 'QBS',
    });
    const merged = mergeTenderRules([
      body.ok ? body.rules : null,
      null,
      document.ok ? document.rules : null,
    ]);
    expect(merged?.selectionMethod).toBe('QCBS');
    expect(merged?.jvEvaluation).toBe('each_member');
    expect(merged?.ambiguityFlags).toEqual(['jv_application_unclear']);
    expect(merged?.evidenceQuotes).toHaveLength(3);
    expect(mergeTenderRules([null, null])).toBeNull();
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
