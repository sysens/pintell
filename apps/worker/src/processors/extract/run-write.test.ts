import { DEFAULT_KEY_CATALOGUE, RequirementExtractor } from '@pintell/ai/extraction';
import { type JsonObject, jsonObjectSchema } from '@pintell/contracts';
import { canonical } from '@pintell/domain/text';
import { describe, expect, it } from 'vitest';

import {
  answer,
  EXPERIENCE_QUOTE,
  NOTICE_BODY,
  PARTS,
  requirementRow,
  ScriptedClaude,
  SUMMARY,
} from './__fixtures__/claude.js';
import { type PipelineResult, runPipeline } from './pipeline.js';
import { reviewStatusFor } from './readings.js';
import {
  buildRunWrite,
  cleanLayers,
  microToUsd,
  type RunContext,
  type RunWrite,
} from './run-write.js';

const now = new Date('2026-09-24T08:00:00.000Z');

async function pass(...replies: Parameters<typeof answer>[0][]): Promise<PipelineResult> {
  const claude = new ScriptedClaude(...replies.map((parts) => answer(parts)));
  return runPipeline({
    layers: ['L1', 'L2'],
    noticeBody: canonical(NOTICE_BODY),
    documents: [],
    referenceYear: 2026,
    seedKeys: [],
    roleSlugs: ['team_leader', 'road_engineer'],
    keys: DEFAULT_KEY_CATALOGUE,
    extractor: new RequirementExtractor(claude),
  });
}

/** One layer's notes from the run's stats, as the console reads them. */
function layerNotes(write: RunWrite, layer: string): JsonObject {
  const layers = jsonObjectSchema.array().safeParse(write.run.stats.layers);
  const report = layers.success ? layers.data.find((item) => item.layer === layer) : undefined;
  const notes = jsonObjectSchema.safeParse(report?.notes);
  return notes.success ? notes.data : {};
}

const context: RunContext = {
  noticeId: 'OP-1',
  target: { kind: 'public' },
  knownRoles: new Set(['team_leader']),
  finishedAt: now,
  stats: { reason: 'schedule' },
  withSummary: true,
};

describe('buildRunWrite', () => {
  it('holds a requirement below the confidence threshold for review', async () => {
    const result = await pass({
      requirements: [
        requirementRow('general_experience_years', EXPERIENCE_QUOTE, { confidence: 0.4 }),
      ],
    });
    const write = buildRunWrite(result, context);
    const byKey = new Map(write.rows.requirements.map((row) => [row.key, row.reviewStatus]));
    expect(byKey.get('general_experience_years')).toBe('pending');
    expect(byKey.get('annual_turnover_avg')).toBe('not_required');
    expect(write.run.stats).toMatchObject({ pendingReview: 1, requirements: 3, verified: 3 });
  });

  it('registers each other: key once, with its labels, before any requirement uses it', async () => {
    const result = await pass({
      requirements: [requirementRow('other:site_visit', EXPERIENCE_QUOTE, { label: 'Site visit' })],
    });
    const write = buildRunWrite(result, context);
    expect(write.rows.otherKeys).toEqual([
      {
        key: 'other:site_visit',
        labelEn: 'Site visit',
        labelUz: 'Umumiy tajriba yillari',
        labelRu: 'Годы общего опыта',
      },
    ]);
  });

  it('stores an expert role only when the taxonomy knows it', async () => {
    const result = await pass({
      expertPositions: [
        {
          evidenceQuote: EXPERIENCE_QUOTE,
          title: 'Team Leader',
          roleSlug: 'team_leader',
          count: 1,
          isMandatory: true,
        },
        {
          evidenceQuote: EXPERIENCE_QUOTE,
          title: 'Road Engineer',
          roleSlug: 'road_engineer',
          count: 2,
          isMandatory: true,
        },
      ],
    });
    const write = buildRunWrite(result, context);
    expect(write.rows.experts.map((row) => [row.title, row.roleSlug])).toEqual([
      ['Team Leader', 'team_leader'],
      ['Road Engineer', null],
    ]);
    expect(write.run.stats).toMatchObject({ expertsUnmapped: 1 });
  });

  it('records spend, models and the summary with its review state', async () => {
    const result = await pass({ scopeSummary: SUMMARY, extractionConfidence: 0.5 });
    const write = buildRunWrite(result, context);
    expect(write.run).toMatchObject({
      layers: ['L1', 'L2'],
      model: 'claude-opus-5',
      status: 'ok',
      // The notice body was read by the three requests of the full answer.
      inputTokens: PARTS * 1000,
      outputTokens: PARTS * 200,
      cacheReadTokens: PARTS * 400,
      cacheWriteTokens: PARTS * 50,
      finishedAt: now,
    });
    expect(Number(write.run.costUsd)).toBeGreaterThan(0);
    expect(write.summary).toEqual({
      scopeSummary: SUMMARY.en,
      scopeSummaryUz: SUMMARY.uz,
      scopeSummaryRu: SUMMARY.ru,
      extractionConfidence: 0.5,
      reviewStatus: 'pending',
    });
    expect(write.scope).toEqual({ kind: 'public', replaceLayers: ['L1', 'L2'] });
  });

  it('never replaces the rows of a layer that failed', async () => {
    const claude = new ScriptedClaude(new Error('overloaded'));
    const result = await runPipeline({
      layers: ['L1', 'L2'],
      noticeBody: canonical(NOTICE_BODY),
      documents: [],
      referenceYear: null,
      seedKeys: [],
      roleSlugs: [],
      keys: DEFAULT_KEY_CATALOGUE,
      extractor: new RequirementExtractor(claude),
    });
    expect(cleanLayers(result)).toEqual(['L1']);
    expect(buildRunWrite(result, context).scope).toEqual({ kind: 'public', replaceLayers: ['L1'] });
  });

  it('keeps a private upload out of the public summary', async () => {
    const result = await pass({ scopeSummary: SUMMARY });
    const write = buildRunWrite(result, {
      ...context,
      target: { kind: 'private', ownerOrganizationId: 'org-1', documentId: 'doc-1' },
      withSummary: false,
    });
    expect(write.summary).toBeNull();
    expect(write.scope).toEqual({
      kind: 'private',
      ownerOrganizationId: 'org-1',
      documentId: 'doc-1',
    });
  });
});

describe('money and review helpers', () => {
  it('writes integer micro-dollars as a six-decimal string', () => {
    expect(microToUsd(1_234_567)).toBe('1.234567');
    expect(microToUsd(0)).toBe('0.000000');
  });

  it('sends only a known low confidence to review', () => {
    expect(reviewStatusFor(0.69)).toBe('pending');
    expect(reviewStatusFor(0.7)).toBe('not_required');
    expect(reviewStatusFor(null)).toBe('not_required');
  });

  it('stores what the reading says a criterion decides and leaves open', async () => {
    const result = await pass({
      requirements: [
        requirementRow('general_experience_years', EXPERIENCE_QUOTE, {
          tier: 'minimum',
          ambiguityFlags: ['period_unclear'],
        }),
      ],
    });
    const row = buildRunWrite(result, context).rows.requirements.find(
      (requirement) => requirement.key === 'general_experience_years',
    );
    expect(row).toMatchObject({ tier: 'minimum', ambiguityFlags: ['period_unclear'] });
  });

  it('keeps the tender rules only when every quote is in the notice, and never from an upload', async () => {
    const rules = {
      evidenceQuotes: [EXPERIENCE_QUOTE],
      selectionMethod: 'QCBS',
      submissionLanguages: ['en'],
      jvAllowed: true,
      jvEvaluation: 'each_member',
      subconsultantExperienceCounted: false,
      oneEoiPerFirm: true,
      keyExpertsEvaluatedAtShortlist: false,
      ambiguityFlags: ['jv_application_unclear'],
    };
    const grounded = buildRunWrite(await pass({ tenderRules: rules }), context);
    expect(grounded.tenderRules).toMatchObject({
      jvEvaluation: 'each_member',
      oneEoiPerFirm: true,
    });
    const dropped = (write: RunWrite) => layerNotes(write, 'L2').tender_rules_dropped;
    expect(dropped(grounded)).toBe(0);
    const invented = await pass({
      tenderRules: { ...rules, evidenceQuotes: [EXPERIENCE_QUOTE, 'JVs are not permitted.'] },
    });
    const inventedWrite = buildRunWrite(invented, context);
    expect(inventedWrite.tenderRules).toBeNull();
    // The drop shows in the run's stats, not as a tender that states no rules.
    expect(dropped(inventedWrite)).toBe(1);
    const upload: RunContext = {
      ...context,
      target: { kind: 'private', ownerOrganizationId: 'org_1', documentId: 'doc_1' },
    };
    expect(buildRunWrite(await pass({ tenderRules: rules }), upload).tenderRules).toBeNull();
  });
});
