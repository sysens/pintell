import { expressionNodeSchema, jsonValueSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { validate } from '../__fixtures__/json-schema.js';
import { ANSWER_FORMAT } from '../chat/answer.js';
import { CLASSIFICATION_FORMAT } from '../enrichment/classification.js';
import { toStructuredSchema } from './structured-schema.js';

const sample = (value: object) => jsonValueSchema.parse(JSON.parse(JSON.stringify(value)));

describe('toStructuredSchema', () => {
  it('turns discriminated unions into anyOf and closes every object', () => {
    const schema = toStructuredSchema(
      z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('a'), size: z.number() }),
        z.object({ kind: z.literal('b') }),
      ]),
    );
    expect(schema.anyOf).toHaveLength(2);
    expect(schema.anyOf?.every((variant) => variant.additionalProperties === false)).toBe(true);
  });

  it('moves rejected constraints into a description hint instead of dropping them', () => {
    const schema = toStructuredSchema(
      z.object({
        name: z.string().min(1).max(300).describe('A name'),
        count: z.number().int().min(1),
      }),
    );
    expect(schema.properties?.name).toEqual({
      type: 'string',
      description: 'A name\n(minLength 1, maxLength 300)',
    });
    expect(schema.properties?.count).toEqual({ type: 'integer', description: '(minimum 1)' });
  });

  it('keeps minItems of 0 or 1 and hints the rest', () => {
    const schema = toStructuredSchema(
      z.object({ one: z.array(z.string()).min(1), two: z.array(z.string()).min(2) }),
    );
    expect(schema.properties?.one?.minItems).toBe(1);
    expect(schema.properties?.two?.minItems).toBeUndefined();
    expect(schema.properties?.two?.description).toBe('(minItems 2)');
  });

  it('writes a reused leaf where it is used, and keeps a reused object shared', () => {
    const quote = z.string().describe('Copied from the source');
    const pair = z.object({ left: z.string(), right: z.string() });
    const schema = toStructuredSchema(
      z.object({ a: quote, b: quote, c: z.array(quote), first: pair, second: pair.nullable() }),
    );
    const leaf = { type: 'string', description: 'Copied from the source' };
    expect(schema.properties?.a).toEqual(leaf);
    expect(schema.properties?.b).toEqual(leaf);
    expect(schema.properties?.c?.items).toEqual(leaf);
    // The object is written once and referenced from both places.
    expect(Object.keys(schema.$defs ?? {})).toHaveLength(1);
    expect(schema.properties?.first?.$ref).toBeDefined();
    expect(schema.properties?.second?.anyOf?.[0]?.$ref).toBe(schema.properties?.first?.$ref);
    expect(
      validate(
        schema,
        sample({ a: 'x', b: 'y', c: ['z'], first: { left: 'l', right: 'r' }, second: null }),
      ),
    ).toEqual([]);
  });

  it('rejects the recursive contracts grammar — it must be unrolled', () => {
    expect(() => toStructuredSchema(expressionNodeSchema)).toThrow(/recursive|\$ref/i);
  });

  it('rejects constructs structured outputs cannot express', () => {
    expect(() => toStructuredSchema(z.tuple([z.string(), z.number()]))).toThrow();
  });

  it('derives chat and classification formats that accept realistic answers', () => {
    expect(
      validate(ANSWER_FORMAT, sample({ claims: [{ text: 'A claim.', sources: [0, 2] }] })),
    ).toEqual([]);
    expect(
      validate(ANSWER_FORMAT, sample({ claims: [{ text: 'Uncited.', sources: [] }] })),
    ).not.toEqual([]);
    expect(
      validate(
        CLASSIFICATION_FORMAT,
        sample({ category: 'consulting', confidence: 0.8, rationale: 'An REOI.' }),
      ),
    ).toEqual([]);
    expect(
      validate(
        CLASSIFICATION_FORMAT,
        sample({ category: 'unknown', confidence: 0.8, rationale: 'x' }),
      ),
    ).not.toEqual([]);
  });
});
