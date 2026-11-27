import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ANSWER_FORMAT } from '../chat/answer.js';
import { CLASSIFICATION_FORMAT } from '../enrichment/classification.js';
import { GRAMMAR_WEIGHT_BUDGET, GRAMMAR_WEIGHT_LIMIT, grammarWeight } from './grammar-weight.js';
import { type StructuredSchema, toStructuredSchema } from './structured-schema.js';

const text: StructuredSchema = { type: 'string' };
const object = (properties: Record<string, StructuredSchema>): StructuredSchema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const fields = (count: number, of: (index: number) => StructuredSchema) =>
  object(Object.fromEntries(Array.from({ length: count }, (_, index) => [`f${index}`, of(index)])));

// Each figure below is what the live API showed on 2026-11-20: how many fewer
// plain properties a schema could carry beside the construct before the API
// refused it as "too large".
describe('grammarWeight', () => {
  it('counts a property as one, whatever its type, description, name or enum', () => {
    expect(grammarWeight(fields(10, () => text))).toBe(10);
    expect(grammarWeight(fields(10, () => ({ type: 'number' })))).toBe(10);
    expect(grammarWeight(fields(10, () => ({ type: 'string', const: 'scalar' })))).toBe(10);
    expect(
      grammarWeight(fields(10, () => ({ type: 'string', description: 'x'.repeat(400) }))),
    ).toBe(10);
    const big = Array.from({ length: 400 }, (_, index) => `value-${index}`);
    expect(grammarWeight(fields(1, () => ({ type: 'string', enum: big })))).toBe(1);
  });

  it('counts an optional property like a required one', () => {
    expect(grammarWeight({ ...fields(5, () => text), required: [] })).toBe(5);
  });

  it('counts an array as one and a half beside its items', () => {
    expect(grammarWeight(fields(10, () => ({ type: 'array', items: text })))).toBe(25);
    expect(
      grammarWeight(fields(5, () => ({ type: 'array', items: { type: 'array', items: text } }))),
    ).toBe(20);
    expect(grammarWeight(fields(6, () => ({ type: 'array', items: object({ a: text }) })))).toBe(
      21,
    );
  });

  it('counts each alternative of a union as a half beside what it holds', () => {
    const nullable = { anyOf: [text, { type: 'null' as const }] };
    expect(grammarWeight(fields(10, () => nullable))).toBe(20);
    expect(
      grammarWeight(fields(10, () => ({ anyOf: [{ type: 'number' }, text, { type: 'boolean' }] }))),
    ).toBe(25);
    const tagged = (kind: string) => object({ kind: { type: 'string', const: kind }, x: text });
    expect(
      grammarWeight(fields(4, () => ({ anyOf: [tagged('a'), tagged('b'), tagged('c')] }))),
    ).toBe(34);
  });

  it('counts an object by its properties, however deep', () => {
    expect(grammarWeight(fields(5, () => object({ a: text, b: text, c: text })))).toBe(20);
    expect(grammarWeight(fields(5, () => object({ a: object({ b: object({ c: text }) }) })))).toBe(
      20,
    );
  });

  it('counts a definition once, a half beside what it holds, and a reference as nothing more', () => {
    const shared = {
      ...fields(5, () => ({ $ref: '#/$defs/o' })),
      $defs: { o: fields(3, () => text) },
    };
    // Five references and one object of three: the API fitted 62 more properties, not 51.
    expect(grammarWeight(shared)).toBe(8.5);
    const leaf = { ...fields(20, () => ({ $ref: '#/$defs/s' })), $defs: { s: text } };
    expect(grammarWeight(leaf)).toBe(20.5);
  });

  it('leaves room under the limit the API was measured at', () => {
    expect(GRAMMAR_WEIGHT_BUDGET).toBeLessThan(GRAMMAR_WEIGHT_LIMIT);
    // The estimate was at most 1.5 off; the margin has to be several times that.
    expect(GRAMMAR_WEIGHT_LIMIT - GRAMMAR_WEIGHT_BUDGET).toBeGreaterThanOrEqual(6);
  });

  it('finds the other compiled schemas of this package far under the budget', () => {
    for (const schema of [ANSWER_FORMAT, CLASSIFICATION_FORMAT]) {
      expect(grammarWeight(schema)).toBeLessThan(GRAMMAR_WEIGHT_BUDGET / 2);
    }
  });

  it('weighs what toStructuredSchema writes, not what Zod named along the way', () => {
    const word = z.string();
    const schema = toStructuredSchema(z.object({ a: word, b: word, c: word.nullable() }));
    // Three properties and one nullable: a leaf Zod saw three times is no definition.
    expect(schema.$defs).toBeUndefined();
    expect(grammarWeight(schema)).toBe(4);
  });
});
