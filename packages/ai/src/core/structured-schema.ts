import { z } from 'zod';

import { inlineLeaves } from './schema-leaves.js';

type JsonPrimitive = string | number | boolean | null;
type SchemaType = 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';

/**
 * The JSON Schema subset `output_config.format` accepts: no recursion, no
 * numeric or string-length constraints, `additionalProperties: false` on every
 * object, `anyOf` rather than `oneOf`, `minItems` only as 0 or 1. A type alias
 * (not an interface) so it is assignable to the SDK's open record type.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- interfaces lack the implicit index signature the SDK's `schema` field requires
export type StructuredSchema = {
  type?: SchemaType;
  description?: string;
  title?: string;
  properties?: Record<string, StructuredSchema>;
  required?: string[];
  additionalProperties?: false;
  items?: StructuredSchema;
  anyOf?: StructuredSchema[];
  allOf?: StructuredSchema[];
  enum?: JsonPrimitive[];
  const?: JsonPrimitive;
  format?: string;
  minItems?: 0 | 1;
  $ref?: string;
  $defs?: Record<string, StructuredSchema>;
};

type ZodJsonSchema = z.core.JSONSchema.JSONSchema;
type ZodJsonNode = ZodJsonSchema | boolean;

const SUPPORTED_FORMATS = new Set([
  'date-time',
  'time',
  'date',
  'duration',
  'email',
  'hostname',
  'uri',
  'ipv4',
  'ipv6',
  'uuid',
]);

/** Keys that carry meaning but that the API rejects; they become a description hint. */
const HINT_KEYS = [
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'maxItems',
  'uniqueItems',
] as const;

/** Keys handled explicitly or safely dropped (annotations with no effect on the answer). */
const KNOWN_KEYS = new Set<string>([
  ...HINT_KEYS,
  '$schema',
  '$ref',
  '$defs',
  'type',
  'anyOf',
  'oneOf',
  'allOf',
  'description',
  'title',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'const',
  'format',
  'minItems',
  'default',
  'examples',
  'id',
  '$id',
]);

/**
 * Derives the structured-output schema from a Zod schema with zod's own
 * `z.toJSONSchema` (input side, so transforms describe what the model writes)
 * and rewrites it into the accepted subset. Constraints the API rejects are not
 * silently lost: they are appended to the description as a hint to the model,
 * and the Zod schema enforces them again when the answer is parsed.
 *
 * Throws on constructs that cannot be expressed (recursion, tuples,
 * conditionals) — a programmer error, caught by this package's tests.
 */
export function toStructuredSchema(schema: z.ZodType): StructuredSchema {
  const json = z.toJSONSchema(schema, { io: 'input', reused: 'ref', unrepresentable: 'throw' });
  const converted = inlineLeaves(convert(json, '$'));
  assertAcyclic(converted);
  return converted;
}

function convert(node: ZodJsonNode, path: string): StructuredSchema {
  if (typeof node === 'boolean') {
    throw new Error(`${path}: boolean schemas are not supported by structured outputs`);
  }
  for (const key of Object.keys(node)) {
    if (!KNOWN_KEYS.has(key)) {
      throw new Error(
        `${path}: JSON Schema keyword "${key}" is not supported by structured outputs`,
      );
    }
  }
  const out: StructuredSchema = {};
  if (node.$defs !== undefined) {
    out.$defs = mapValues(node.$defs, (child, name) => convert(child, `${path}.$defs.${name}`));
  }
  if (node.$ref !== undefined) {
    out.$ref = node.$ref;
    return out;
  }
  const variants = node.anyOf ?? node.oneOf;
  if (variants !== undefined) {
    out.anyOf = variants.map((variant, index) => convert(variant, `${path}.anyOf[${index}]`));
  } else if (node.allOf !== undefined) {
    out.allOf = node.allOf.map((entry, index) => convert(entry, `${path}.allOf[${index}]`));
  } else if (Array.isArray(node.type)) {
    out.anyOf = node.type.map((type) => ({ type }));
  } else if (node.type !== undefined) {
    out.type = node.type;
  } else if (node.const === undefined && node.enum === undefined) {
    throw new Error(`${path}: a schema needs a type, a union, an enum or a const`);
  }
  copyAnnotations(node, out);
  if (out.type === 'object') {
    const properties = node.properties ?? {};
    out.properties = mapValues(properties, (child, name) => convert(child, `${path}.${name}`));
    out.required = node.required ?? [];
    out.additionalProperties = false;
  } else if (out.type === 'array') {
    if (node.items === undefined || Array.isArray(node.items)) {
      throw new Error(`${path}: arrays need a single items schema`);
    }
    out.items = convert(node.items, `${path}[]`);
    if (node.minItems === 0 || node.minItems === 1) {
      out.minItems = node.minItems;
    }
  }
  const hint = constraintHint(node);
  if (hint !== '') {
    out.description = out.description === undefined ? hint : `${out.description}\n${hint}`;
  }
  return out;
}

function copyAnnotations(node: ZodJsonSchema, out: StructuredSchema): void {
  if (node.description !== undefined) {
    out.description = node.description;
  }
  if (node.title !== undefined) {
    out.title = node.title;
  }
  if (node.enum !== undefined) {
    out.enum = [...node.enum];
  }
  if (node.const !== undefined) {
    out.const = node.const;
  }
  if (node.format !== undefined && SUPPORTED_FORMATS.has(node.format)) {
    out.format = node.format;
  }
}

function constraintHint(node: ZodJsonSchema): string {
  const parts: string[] = [];
  for (const key of HINT_KEYS) {
    const value = node[key];
    if (value === undefined || isSafeIntegerBound(key, value)) {
      continue;
    }
    parts.push(`${key} ${JSON.stringify(value)}`);
  }
  if (typeof node.minItems === 'number' && node.minItems > 1) {
    parts.push(`minItems ${String(node.minItems)}`);
  }
  return parts.length === 0 ? '' : `(${parts.join(', ')})`;
}

/** Zod adds ±MAX_SAFE_INTEGER bounds to every `.int()`; they say nothing to a model. */
function isSafeIntegerBound(key: string, value: string | number | boolean): boolean {
  return (
    (key === 'minimum' || key === 'maximum') &&
    typeof value === 'number' &&
    Math.abs(value) === Number.MAX_SAFE_INTEGER
  );
}

function mapValues<T, R>(
  record: Record<string, T>,
  map: (value: T, key: string) => R,
): Record<string, R> {
  const out: Record<string, R> = {};
  for (const [key, value] of Object.entries(record)) {
    out[key] = map(value, key);
  }
  return out;
}

/** Structured outputs reject recursive schemas; a `$ref` cycle is recursion. */
function assertAcyclic(root: StructuredSchema): void {
  const defs = root.$defs ?? {};
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visitRef = (ref: string): void => {
    const name = ref.startsWith('#/$defs/') ? ref.slice('#/$defs/'.length) : null;
    const target = name === null ? undefined : defs[name];
    if (name === null || target === undefined) {
      throw new Error(`Unresolvable or recursive $ref "${ref}"`);
    }
    if (done.has(name)) {
      return;
    }
    if (visiting.has(name)) {
      throw new Error(`Recursive schema through $ref "${ref}"`);
    }
    visiting.add(name);
    walk(target);
    visiting.delete(name);
    done.add(name);
  };
  const walk = (node: StructuredSchema): void => {
    if (node.$ref !== undefined) {
      visitRef(node.$ref);
    }
    for (const child of children(node)) {
      walk(child);
    }
  };
  walk({ ...root, $defs: {} });
}

export function children(node: StructuredSchema): StructuredSchema[] {
  return [
    ...Object.values(node.properties ?? {}),
    ...(node.items === undefined ? [] : [node.items]),
    ...(node.anyOf ?? []),
    ...(node.allOf ?? []),
    ...Object.values(node.$defs ?? {}),
  ];
}
