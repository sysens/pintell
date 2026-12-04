import { jsonValueSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { resolve, validate, walkSchema } from '../__fixtures__/json-schema.js';
import {
  GRAMMAR_WEIGHT_BUDGET,
  GRAMMAR_WEIGHT_LIMIT,
  grammarWeight,
} from '../core/grammar-weight.js';
import type { StructuredSchema } from '../core/structured-schema.js';
import { answerPayload, expertRow, requirementRow, SUMMARY } from './__fixtures__/answers.js';
import { YEARS_QUOTE } from './__fixtures__/texts.js';
import { buildInstruction } from './instructions.js';
import { answerEnvelopeSchema } from './normalise.js';
import {
  ANSWER_CONTENTS,
  ANSWER_PARTS,
  ANSWER_SECTIONS,
  type ExtractionAnswer,
  extractionOutputFormat,
} from './output-schema.js';

// The taxonomy as large as production's: a schema's weight must not hang on it.
const ROLES = Array.from({ length: 41 }, (_, index) => `role-number-${String(index)}`);
const format = (answer: ExtractionAnswer, withScopeSummary = true) =>
  extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary, answer });
const lists = (answer: ExtractionAnswer, withScopeSummary = true) =>
  Object.keys(format(answer, withScopeSummary).properties ?? {});

/** What a model says of a source when asked for everything. */
const FULL = jsonValueSchema.parse(
  JSON.parse(
    JSON.stringify(
      answerPayload({
        requirements: [requirementRow('general_experience_years', YEARS_QUOTE)],
        expertPositions: [expertRow('Team Leader', 'role-number-1', YEARS_QUOTE)],
        evaluationCriteria: [
          {
            evidenceQuote: YEARS_QUOTE,
            criterion: 'Methodology',
            weightPercent: 40,
            part: 'approach',
            maxPoints: 40,
            passThreshold: null,
            evidenceRequired: null,
          },
        ],
        requiredDocuments: [{ evidenceQuote: YEARS_QUOTE, name: 'Company profile' }],
        scopeSummary: SUMMARY,
      }),
    ),
  ),
);

describe('the answer in parts', () => {
  it('carries every section of the full answer exactly once', () => {
    const carried = ANSWER_PARTS.flatMap((part) => ANSWER_CONTENTS[part]);
    expect([...carried].sort()).toEqual([...ANSWER_SECTIONS].sort());
    expect(new Set(carried).size).toBe(carried.length);
  });

  it('asks each part for its own lists and its confidence, and nothing else', () => {
    expect(lists('requirements')).toEqual(['requirements', 'extractionConfidence']);
    expect(lists('positions')).toEqual(['expertPositions', 'extractionConfidence']);
    expect(lists('selection')).toEqual([
      'evaluationCriteria',
      'requiredDocuments',
      'tenderRules',
      'extractionConfidence',
      'scopeSummary',
    ]);
    expect(lists('selection', false)).not.toContain('scopeSummary');
    // Every list is required, so a part cannot answer with half of itself.
    for (const part of ANSWER_PARTS) {
      expect(format(part).required).toEqual(lists(part));
    }
  });

  it('writes each list as the full answer writes it', () => {
    // Definitions are numbered per schema, so the lists are compared written out in full.
    const written = (root: StructuredSchema, node: StructuredSchema): StructuredSchema => {
      if (node.$ref !== undefined) {
        return written(root, resolve(root, node.$ref));
      }
      const out: StructuredSchema = { ...node };
      if (node.properties !== undefined) {
        out.properties = Object.fromEntries(
          Object.entries(node.properties).map(([name, child]) => [name, written(root, child)]),
        );
      }
      if (node.items !== undefined) {
        out.items = written(root, node.items);
      }
      if (node.anyOf !== undefined) {
        out.anyOf = node.anyOf.map((alternative) => written(root, alternative));
      }
      return out;
    };
    const all = format('all');
    for (const part of ANSWER_PARTS) {
      const schema = format(part);
      for (const section of ANSWER_CONTENTS[part]) {
        expect(written(schema, schema.properties?.[section] ?? {}), section).toEqual(
          written(all, all.properties?.[section] ?? {}),
        );
        expect(schema.properties?.[section], section).toBeDefined();
      }
    }
  });

  it('is one schema per part whatever the other parts depend on', () => {
    const other = { roleSlugs: ['someone-else'], withScopeSummary: false };
    // A new role is no new requirements schema: the API would compile it again for nothing.
    expect(extractionOutputFormat({ ...other, answer: 'requirements' })).toBe(
      format('requirements'),
    );
    expect(
      extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary: false, answer: 'positions' }),
    ).toBe(format('positions'));
    expect(format('selection', false)).not.toBe(format('selection'));
  });

  it('reads its own lists from an answer and leaves the rest empty', () => {
    const requirements = answerEnvelopeSchema('requirements').parse(FULL);
    expect(requirements.requirements).toHaveLength(1);
    expect(requirements.expertPositions).toEqual([]);
    expect(requirements.evaluationCriteria).toEqual([]);
    expect(requirements.scopeSummary).toBeUndefined();
    const selection = answerEnvelopeSchema('selection').parse(FULL);
    expect(selection.requirements).toEqual([]);
    expect(selection.evaluationCriteria).toHaveLength(1);
    expect(selection.requiredDocuments).toHaveLength(1);
    expect(selection.scopeSummary).toEqual(SUMMARY);
    // An answer without its own lists is no answer of that kind.
    expect(answerEnvelopeSchema('selection').safeParse({ extractionConfidence: 1 }).success).toBe(
      false,
    );
  });

  it('accepts in each part the slice of a realistic answer it asked for', () => {
    for (const part of ANSWER_PARTS) {
      const schema = format(part);
      const slice = Object.fromEntries(
        Object.entries(FULL as object).filter(([name]) => name in (schema.properties ?? {})),
      );
      expect(validate(schema, jsonValueSchema.parse(slice)), part).toEqual([]);
    }
  });
});

// The live API refused the one schema that held everything (HTTP 400, "The
// compiled grammar is too large") and gives no way to ask it beforehand that
// is not a real request. These hold the schemas to what it was measured to
// accept, so the next field added fails here and not in production.
describe('what the API compiles', () => {
  it('keeps every part, with or without the summary, within the grammar budget', () => {
    for (const part of ANSWER_PARTS) {
      for (const withScopeSummary of [true, false]) {
        expect(grammarWeight(format(part, withScopeSummary)), part).toBeLessThanOrEqual(
          GRAMMAR_WEIGHT_BUDGET,
        );
      }
    }
  });

  it('weighs the parts as the API was measured to', () => {
    // Measured 2026-11-20 by padding each schema until refused: 63, 29 and 42 of 72.
    expect(grammarWeight(format('requirements'))).toBe(63.5);
    // One number more since: a position's input in working days (2026-12-04).
    expect(grammarWeight(format('positions'))).toBe(29.5);
    expect(grammarWeight(format('selection'))).toBe(41.5);
  });

  it('cannot send everything at once: the full answer is far over the limit', () => {
    expect(grammarWeight(format('all'))).toBeGreaterThan(GRAMMAR_WEIGHT_LIMIT * 1.5);
    expect(grammarWeight(format('all', false))).toBeGreaterThan(GRAMMAR_WEIGHT_LIMIT * 1.5);
  });

  it('does not weigh more for a larger taxonomy or vocabulary', () => {
    const small = extractionOutputFormat({
      roleSlugs: ['team-leader'],
      withScopeSummary: true,
      keys: ['annual_turnover_avg'],
    });
    expect(grammarWeight(small)).toBe(grammarWeight(format('all')));
  });

  it('stays inside the explicit limits: 16 union-typed and 24 optional parameters', () => {
    for (const part of ANSWER_PARTS) {
      let unions = 0;
      let optional = 0;
      for (const [, node] of walkSchema(format(part))) {
        unions += node.anyOf === undefined ? 0 : 1;
        if (node.type === 'object') {
          const required = new Set(node.required ?? []);
          optional += Object.keys(node.properties ?? {}).filter(
            (name) => !required.has(name),
          ).length;
        }
      }
      expect(unions, part).toBeLessThanOrEqual(16);
      expect(optional, part).toBeLessThanOrEqual(24);
    }
  });

  it('names no leaf by reference: a definition is an object, an array or a union', () => {
    for (const answer of ['all', ...ANSWER_PARTS] as const) {
      for (const definition of Object.values(format(answer).$defs ?? {})) {
        expect(
          definition.properties ?? definition.items ?? definition.anyOf,
          JSON.stringify(definition).slice(0, 80),
        ).toBeDefined();
      }
    }
  });
});

describe('the instruction of each part', () => {
  const instruction = (answer: ExtractionAnswer, withScopeSummary = true) =>
    buildInstruction({
      kind: 'document',
      excludeKeys: new Set(['bid_security']),
      referenceYear: null,
      withScopeSummary,
      chunk: null,
      answer,
    });

  it('says what the request reads and that the rest is read beside it', () => {
    expect(instruction('requirements')).toContain('Only the qualification criteria are wanted');
    expect(instruction('requirements')).toContain('read from this same text in separate calls');
    expect(instruction('positions')).toContain('Only the expert positions are wanted');
    expect(instruction('selection')).toContain('Only how the selection is run is wanted');
    expect(instruction('all')).not.toContain('Only ');
  });

  it('names the keys already read only to the request that could return them', () => {
    expect(instruction('requirements')).toContain('bid_security');
    expect(instruction('all')).toContain('bid_security');
    expect(instruction('positions')).not.toContain('bid_security');
    expect(instruction('selection')).not.toContain('bid_security');
  });

  it('tells only the request that carries the summary when none is wanted', () => {
    const none = 'This call does not ask for a scope summary.';
    expect(instruction('selection', false)).toContain(none);
    expect(instruction('all', false)).toContain(none);
    expect(instruction('selection', true)).not.toContain(none);
    expect(instruction('requirements', false)).not.toContain(none);
    expect(instruction('positions', false)).not.toContain(none);
  });
});
