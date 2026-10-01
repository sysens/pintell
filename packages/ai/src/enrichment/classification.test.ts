import { describe, expect, it } from 'vitest';

import { jsonMessage, refusal, ScriptedClaude, turnText } from '../__fixtures__/claude.js';
import {
  buildClassificationRequest,
  CLASSIFICATION_FORMAT,
  CLASSIFICATION_SYSTEM_PROMPT,
  type ClassificationInput,
  classifyTender,
  MODEL_CATEGORIES,
  shouldEscalateClassification,
} from './classification.js';

const INPUT: ClassificationInput = {
  noticeType: 'Request for Expression of Interest',
  title: 'Design supervision consultant for the Uzgen road',
  projectName: 'Regional Economic Development Project',
  procurementMethod: 'Quality And Cost-Based Selection',
  country: 'Kyrgyz Republic',
  bodyText: 'The Agency invites eligible consulting firms to express interest.',
};

describe('classifyTender', () => {
  it('pins the answer to the six directions and caches the frozen prompt', () => {
    const request = buildClassificationRequest(INPUT);
    expect(MODEL_CATEGORIES).toEqual([
      'construction',
      'consulting',
      'supply',
      'services',
      'it',
      'other',
    ]);
    expect(CLASSIFICATION_FORMAT.properties?.category?.enum).toEqual([...MODEL_CATEGORIES]);
    expect(request.system).toEqual([
      { type: 'text', text: CLASSIFICATION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
    ]);
    expect(request.output_config?.effort).toBe('low');
    const content = turnText(request);
    expect(content).toContain('Title: Design supervision consultant');
    expect(content).toContain('Notice text:\nThe Agency invites');
  });

  it('says so when the notice published no body text', () => {
    const content = turnText(buildClassificationRequest({ ...INPUT, bodyText: '  ' }));
    expect(content).toContain('(the notice published no body text)');
  });

  it('returns the category, a clamped confidence and the rationale', async () => {
    const client = new ScriptedClaude([
      jsonMessage({
        category: 'consulting',
        confidence: 1.3,
        rationale: '  An REOI for a consultant.  ',
      }),
    ]);
    const result = await classifyTender(client, INPUT, { now: () => 0 });
    expect(result.ok && result.value).toEqual({
      category: 'consulting',
      confidence: 1,
      rationale: 'An REOI for a consultant.',
    });
  });

  it('rejects a category outside the set rather than storing it', async () => {
    const client = new ScriptedClaude([
      jsonMessage({ category: 'unknown', confidence: 0.4, rationale: 'x' }),
    ]);
    expect(await classifyTender(client, INPUT)).toMatchObject({
      ok: false,
      reason: 'invalid_output',
    });
  });

  it('reports a refusal as data, so the caller keeps the rule result', async () => {
    expect(await classifyTender(new ScriptedClaude([refusal()]), INPUT)).toMatchObject({
      ok: false,
      reason: 'refused',
    });
  });
});

describe('escalation to the model (L-12)', () => {
  const base = {
    enabled: true,
    ruleConfidence: 0.3,
    currentSource: 'rules' as const,
    force: false,
  };

  it('asks the model only when the rules are unsure', () => {
    expect(shouldEscalateClassification(base)).toEqual({ escalate: true, reason: 'rules_unsure' });
    expect(shouldEscalateClassification({ ...base, ruleConfidence: 0.9 })).toEqual({
      escalate: false,
      reason: 'rules_confident',
    });
  });

  it('is gated separately: a key for extraction is not consent to classify', () => {
    expect(shouldEscalateClassification({ ...base, enabled: false })).toEqual({
      escalate: false,
      reason: 'disabled',
    });
  });

  it('protects ai and manual categories unless an operator forces a re-read', () => {
    expect(shouldEscalateClassification({ ...base, currentSource: 'manual' })).toEqual({
      escalate: false,
      reason: 'protected',
    });
    expect(shouldEscalateClassification({ ...base, currentSource: 'ai' })).toEqual({
      escalate: false,
      reason: 'protected',
    });
    expect(shouldEscalateClassification({ ...base, currentSource: 'manual', force: true })).toEqual(
      { escalate: true, reason: 'forced' },
    );
  });
});
