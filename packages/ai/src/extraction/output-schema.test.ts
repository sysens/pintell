import {
  CANONICAL_REQUIREMENT_KEYS,
  expressionNodeSchema,
  jsonValueSchema,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  requirementDraftSchema,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { resolve, validate, walkSchema } from '../__fixtures__/json-schema.js';
import type { StructuredSchema } from '../core/structured-schema.js';
import { answerPayload, expertRow, requirementRow, SUMMARY } from './__fixtures__/answers.js';
import { REAL_QUOTE, TURNOVER_QUOTE, YEARS_QUOTE } from './__fixtures__/texts.js';
import { extractionEnvelopeSchema } from './answer-envelope.js';
import { namespaceKey, normaliseEnvelope } from './normalise.js';
import { extractionOutputFormat } from './output-schema.js';
import { WORKED_EXAMPLES } from './prompt/grammar.js';

const ROLES = ['team-leader', 'gender-specialist'];
const SCHEMA = extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary: true });

function field(schema: StructuredSchema, name: string): StructuredSchema {
  const resolved = schema.$ref === undefined ? schema : resolve(SCHEMA, schema.$ref);
  const property = resolved.properties?.[name];
  if (property === undefined) {
    throw new Error(`No property ${name}`);
  }
  return property.$ref === undefined ? property : resolve(SCHEMA, property.$ref);
}

function arrayItem(name: string): StructuredSchema {
  const items = field(SCHEMA, name).items;
  if (items === undefined) {
    throw new Error(`${name} is not an array`);
  }
  return items.$ref === undefined ? items : resolve(SCHEMA, items.$ref);
}

const expressionSchema = field(arrayItem('requirements'), 'expression');
// A node's kind is one word, or either of two where two nodes share an object (`all`, `any`).
const offeredKinds = (expressionSchema.anyOf ?? []).flatMap((variant) => {
  const kind = field(variant, 'kind');
  return kind.enum ?? [kind.const];
});

/** A realistic answer using every node kind the schema offers, and money. */
const SAMPLE = jsonValueSchema.parse(
  JSON.parse(
    JSON.stringify(
      answerPayload({
        requirements: [
          requirementRow('similar_contracts_count', REAL_QUOTE, {
            expression: WORKED_EXAMPLES[1]?.expression ?? null,
          }),
          requirementRow('annual_turnover_avg', TURNOVER_QUOTE, {
            expression: {
              kind: 'scalar',
              key: 'annual_turnover_avg',
              op: '>=',
              value: { amount: 28_000_000, currency: 'USD' },
            },
          }),
          requirementRow('quality_certification', 'The Bidder shall hold ISO 9001.', {
            expression: {
              kind: 'all',
              children: [
                {
                  kind: 'exists',
                  entity: 'certificates',
                  where: [{ field: 'name', op: '==', value: 'ISO 9001' }],
                },
              ],
            },
          }),
          requirementRow('not_debarred', 'Debarred firms are not eligible.', {
            expression: { kind: 'not', child: { kind: 'exists', entity: 'debarments' } },
          }),
          requirementRow('other:museum_experience', YEARS_QUOTE),
        ],
        expertPositions: [
          expertRow('Team Leader', 'team-leader', YEARS_QUOTE),
          expertRow('Curator', null, YEARS_QUOTE),
        ],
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
        requiredDocuments: [{ evidenceQuote: YEARS_QUOTE, name: 'Certificate of registration' }],
        scopeSummary: SUMMARY,
      }),
    ),
  ),
);

describe('the schema and the engine agree (the legacy production bug)', () => {
  it('offers every node kind of the grammar, and each one parses in the engine', () => {
    expect(offeredKinds.sort()).toEqual(['all', 'any', 'count', 'exists', 'not', 'scalar']);
    for (const example of WORKED_EXAMPLES) {
      expect(expressionNodeSchema.safeParse(example.expression).success, example.sentence).toBe(
        true,
      );
    }
  });

  it('uses the engine discriminator `kind`, never `type`', () => {
    for (const variant of expressionSchema.anyOf ?? []) {
      const resolved = variant.$ref === undefined ? variant : resolve(SCHEMA, variant.$ref);
      expect(Object.keys(resolved.properties ?? {})).toContain('kind');
      expect(Object.keys(resolved.properties ?? {})).not.toContain('type');
    }
  });

  it('accepts a realistic answer, which then parses into contracts drafts', () => {
    expect(validate(SCHEMA, SAMPLE)).toEqual([]);
    const envelope = extractionEnvelopeSchema.parse(SAMPLE);
    const output = normaliseEnvelope(envelope, { roleSlugs: ROLES, excludeKeys: new Set() });
    expect(output.rejected).toEqual([]);
    expect(output.requirements).toHaveLength(5);
    for (const requirement of output.requirements) {
      expect(requirementDraftSchema.safeParse(requirement).success).toBe(true);
    }
    expect(output.expertPositions.map((position) => position.roleSlug)).toEqual([
      'team-leader',
      null,
    ]);
    expect(output.scopeSummary).toEqual(SUMMARY);
  });

  it('rejects an answer in the wrong vocabulary', () => {
    const wrong = jsonValueSchema.parse(
      JSON.parse(
        JSON.stringify(
          answerPayload({
            requirements: [
              requirementRow('x', 'q', {
                expression: { type: 'scalar', field: 'x', op: '>=', value: 1 },
              }),
            ],
          }),
        ),
      ),
    );
    expect(validate(SCHEMA, wrong)).not.toEqual([]);
  });
});

describe('the schema is usable as a structured-output format', () => {
  const UNSUPPORTED = [
    'minimum',
    'maximum',
    'exclusiveMinimum',
    'exclusiveMaximum',
    'minLength',
    'maxLength',
    'maxItems',
    'multipleOf',
    'uniqueItems',
    'pattern',
    'oneOf',
    '$schema',
    'default',
  ];

  it('uses no keyword the API rejects — one `minimum` failed every legacy call', () => {
    for (const [path, node] of walkSchema(SCHEMA)) {
      for (const keyword of UNSUPPORTED) {
        expect(Object.keys(node), `${path} carries ${keyword}`).not.toContain(keyword);
      }
      if (node.minItems !== undefined) {
        expect([0, 1]).toContain(node.minItems);
      }
    }
  });

  it('forbids undeclared properties on every object', () => {
    for (const [path, node] of walkSchema(SCHEMA)) {
      if (node.type === 'object') {
        expect(node.additionalProperties, path).toBe(false);
      }
    }
  });

  it('requires the quote of every row', () => {
    for (const section of [
      'requirements',
      'expertPositions',
      'evaluationCriteria',
      'requiredDocuments',
    ]) {
      expect(arrayItem(section).required, section).toContain('evidenceQuote');
    }
  });

  it('offers the canonical keys as an enum beside the other: escape', () => {
    const variants = field(arrayItem('requirements'), 'key').anyOf ?? [];
    expect(variants.find((variant) => variant.enum !== undefined)?.enum).toEqual([
      ...CANONICAL_REQUIREMENT_KEYS,
    ]);
    expect(
      variants.some((variant) => variant.type === 'string' && variant.enum === undefined),
    ).toBe(true);
  });

  it("offers the profile's own names — keys, entities, fields — as enums beside an escape", () => {
    const leaf = (kind: string): StructuredSchema => {
      const variant = (expressionSchema.anyOf ?? [])
        .map((entry) => (entry.$ref === undefined ? entry : resolve(SCHEMA, entry.$ref)))
        .find((entry) => field(entry, 'kind').const === kind);
      if (variant === undefined) {
        throw new Error(`No ${kind} node`);
      }
      return variant;
    };
    const offered = (schema: StructuredSchema): NonNullable<StructuredSchema['enum']> =>
      (schema.anyOf ?? []).find((variant) => variant.enum !== undefined)?.enum ?? [];
    expect(offered(field(leaf('scalar'), 'key'))).toEqual(
      PROFILE_SCALAR_FIELDS.map((entry) => entry.key),
    );
    expect(offered(field(leaf('count'), 'entity'))).toEqual(
      PROFILE_COLLECTIONS.map((entry) => entry.entity),
    );
    const where = field(leaf('exists'), 'where');
    const filter = (where.anyOf ?? [where])
      .map((entry) => entry.items)
      .find((entry) => entry !== undefined);
    const filterItem = filter?.$ref === undefined ? filter : resolve(SCHEMA, filter.$ref);
    expect(offered(field(filterItem ?? {}, 'field'))).toContain('completed_year');
  });

  it('offers the taxonomy roles as an enum, and null when nothing fits', () => {
    const variants = (field(arrayItem('expertPositions'), 'roleSlug').anyOf ?? []).map((variant) =>
      variant.$ref === undefined ? variant : resolve(SCHEMA, variant.$ref),
    );
    expect(variants.some((variant) => JSON.stringify(variant.enum) === JSON.stringify(ROLES))).toBe(
      true,
    );
    expect(variants.some((variant) => variant.type === 'null')).toBe(true);
  });

  it('still asks for positions without a taxonomy, with the role always null', () => {
    const bare = extractionOutputFormat({ roleSlugs: [], withScopeSummary: true });
    const items = bare.properties?.expertPositions?.items;
    const role = (items?.$ref === undefined ? items : resolve(bare, items.$ref))?.properties
      ?.roleSlug;
    expect(role?.type).toBe('null');
  });

  it('leaves the summary out when the call does not want it', () => {
    const chunk = extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary: false });
    expect(Object.keys(chunk.properties ?? {})).not.toContain('scopeSummary');
    expect(SCHEMA.required).toContain('scopeSummary');
  });

  it('is memoised, so the bytes sent are stable across calls', () => {
    expect(extractionOutputFormat({ roleSlugs: ROLES, withScopeSummary: true })).toBe(SCHEMA);
  });
});

describe('namespaceKey (R9)', () => {
  it('keeps canonical keys and namespaces everything else as other:<snake_case>', () => {
    expect(namespaceKey('annual_turnover_avg')).toBe('annual_turnover_avg');
    expect(namespaceKey('Museum Experience')).toBe('other:museum_experience');
    expect(namespaceKey('other:Site Visit!')).toBe('other:site_visit');
    expect(namespaceKey('2 years')).toBe('other:years');
  });
});
