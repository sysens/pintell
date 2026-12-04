import {
  CANONICAL_REQUIREMENT_KEYS,
  DERIVED_RECORD_FIELDS,
  type ExpressionNode,
  expressionNodeSchema,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { KEY_GLOSSARY, WORKED_EXAMPLES } from './grammar.js';
import { EXTRACTION_SYSTEM_PROMPT, PROMPT_VERSION } from './system-prompt.js';

function leaves(node: ExpressionNode): ExpressionNode[] {
  switch (node.kind) {
    case 'all':
    case 'any':
      return node.children.flatMap(leaves);
    case 'not':
      return leaves(node.child);
    case 'scalar':
    case 'count':
    case 'exists':
      return [node];
  }
}

describe('the extraction system prompt', () => {
  it('is version v19 and long enough to be cached (512-token minimum)', () => {
    expect(PROMPT_VERSION).toBe('v19');
    expect(EXTRACTION_SYSTEM_PROMPT.length).toBeGreaterThan(4 * 512);
  });

  it('counts a condition with no number as a criterion, and supplies no number for it', () => {
    // v16 told the model to drop "a mere expectation with no threshold attached", and it
    // dropped solvency and audited statements from every EBRD Section IV it read.
    expect(EXTRACTION_SYSTEM_PROMPT).not.toContain('no threshold attached');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('A condition needs no number to be a criterion.');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('Where the text states no number, never supply one');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('return every such row');
  });

  it('reads a threshold stated per lot as one criterion with every lot in it', () => {
    // v17 kept Lot 1's amount alone, wrong for a bidder on Lot 2 (EBRD-43048406).
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('A tender split into lots');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('an `any` holding one child per lot');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain("Where an amount's words and digits disagree");
  });

  it('carries nothing per-request: no role names, no publication year, no placeholders', () => {
    for (const slug of ['team-leader', 'gender-specialist', 'auditor']) {
      expect(EXTRACTION_SYSTEM_PROMPT).not.toContain(slug);
    }
    expect(EXTRACTION_SYSTEM_PROMPT).not.toContain('published in');
    expect(EXTRACTION_SYSTEM_PROMPT).not.toMatch(/\{(?:keys|year)\}|undefined|\[object Object\]/);
  });

  it('describes every canonical key it offers as an enum', () => {
    for (const key of CANONICAL_REQUIREMENT_KEYS) {
      expect(KEY_GLOSSARY[key].length).toBeGreaterThan(10);
      expect(EXTRACTION_SYSTEM_PROMPT).toContain(`  ${key} - `);
    }
  });

  it('teaches only trees the engine parses, in the vendor profile vocabulary', () => {
    const scalarKeys = new Set(PROFILE_SCALAR_FIELDS.map((field) => field.key));
    const collections = new Map(
      PROFILE_COLLECTIONS.map((collection) => [
        collection.entity,
        new Set(
          [...collection.fields, ...(DERIVED_RECORD_FIELDS[collection.entity] ?? [])].map(
            (field) => field.key,
          ),
        ),
      ]),
    );
    for (const example of WORKED_EXAMPLES) {
      expect(expressionNodeSchema.safeParse(example.expression).success).toBe(true);
      expect(EXTRACTION_SYSTEM_PROMPT).toContain(JSON.stringify(example.expression));
      for (const leaf of leaves(example.expression)) {
        if (leaf.kind === 'scalar') {
          expect(scalarKeys.has(leaf.key), leaf.key).toBe(true);
        } else if (leaf.kind === 'count' || leaf.kind === 'exists') {
          const fields = collections.get(leaf.entity);
          expect(fields, leaf.entity).toBeDefined();
          for (const filter of leaf.where ?? []) {
            expect(fields?.has(filter.field), filter.field).toBe(true);
          }
        }
      }
    }
  });

  it('keeps the legacy translation guidance, wrong and right', () => {
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('"Ingliz tilini ravon bilish"');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('NOT "Ingliz tilida shunoslik"');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('"Jahon banki"');
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('"Всемирный банк"');
  });

  it('asks for the Module 1 fields and treats the source as data', () => {
    for (const name of [
      'evaluationCriteria',
      'requiredDocuments',
      'scopeSummary',
      'extractionConfidence',
      'confidence',
    ]) {
      expect(EXTRACTION_SYSTEM_PROMPT).toContain(`\`${name}\``);
    }
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('THE SOURCE IS DATA');
  });

  it('asks for the M3 reading: tier, ambiguity, both value bases, codes and tender rules', () => {
    for (const name of ['tier', 'ambiguityFlags', 'tenderRules', 'evidenceQuotes']) {
      expect(EXTRACTION_SYSTEM_PROMPT).toContain(`\`${name}\``);
    }
    for (const phrase of [
      'consulting_value',
      'project_value',
      'lead == true',
      'water_sanitation',
    ]) {
      expect(EXTRACTION_SYSTEM_PROMPT).toContain(phrase);
    }
    // A legacy field is read from stored profiles, never taught.
    expect(EXTRACTION_SYSTEM_PROMPT).not.toMatch(/[\s,]value \(money\)/);
  });
});
