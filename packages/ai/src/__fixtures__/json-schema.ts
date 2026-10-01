import type { JsonValue } from '@pintell/contracts';

import type { StructuredSchema } from '../core/structured-schema.js';

/**
 * A validator for the structured-output subset, so tests can check that the
 * schema actually sent to the API accepts a realistic answer — not merely the
 * Zod schema it was derived from.
 */
export function validate(schema: StructuredSchema, value: JsonValue, root = schema, path = '$'): string[] {
  if (schema.$ref !== undefined) {
    return validate(resolve(root, schema.$ref), value, root, path);
  }
  if (schema.anyOf !== undefined) {
    const passing = schema.anyOf.some((variant) => validate(variant, value, root, path).length === 0);
    return passing ? [] : [`${path}: matches no anyOf variant`];
  }
  if (schema.allOf !== undefined) {
    return schema.allOf.flatMap((part) => validate(part, value, root, path));
  }
  const errors: string[] = [];
  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum !== undefined && !schema.enum.some((option) => option === value)) {
    errors.push(`${path}: ${JSON.stringify(value)} is not in the enum`);
  }
  if (schema.type !== undefined && !hasType(value, schema.type)) {
    return [...errors, `${path}: expected ${schema.type}`];
  }
  if (Array.isArray(value) && schema.items !== undefined) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${path}: fewer than ${String(schema.minItems)} items`);
    }
    const items = schema.items;
    value.forEach((item, index) => errors.push(...validate(items, item, root, `${path}[${String(index)}]`)));
  }
  if (isObject(value) && schema.properties !== undefined) {
    for (const name of schema.required ?? []) {
      if (!(name in value)) {
        errors.push(`${path}.${name}: required`);
      }
    }
    for (const [name, child] of Object.entries(value)) {
      const property = schema.properties[name];
      if (property === undefined) {
        errors.push(`${path}.${name}: not allowed`);
      } else {
        errors.push(...validate(property, child, root, `${path}.${name}`));
      }
    }
  }
  return errors;
}

export function resolve(root: StructuredSchema, ref: string): StructuredSchema {
  const name = ref.replace('#/$defs/', '');
  const target = root.$defs?.[name];
  if (target === undefined) {
    throw new Error(`Unresolvable $ref ${ref}`);
  }
  return target;
}

/** Every node of a schema, with its path, following no refs. */
export function* walkSchema(
  schema: StructuredSchema,
  path = '$',
): Generator<[string, StructuredSchema]> {
  yield [path, schema];
  for (const [name, child] of Object.entries(schema.properties ?? {})) {
    yield* walkSchema(child, `${path}.${name}`);
  }
  if (schema.items !== undefined) {
    yield* walkSchema(schema.items, `${path}[]`);
  }
  for (const [index, variant] of (schema.anyOf ?? []).entries()) {
    yield* walkSchema(variant, `${path}|${String(index)}`);
  }
  for (const [name, definition] of Object.entries(schema.$defs ?? {})) {
    yield* walkSchema(definition, `#/$defs/${name}`);
  }
}

function isObject(value: JsonValue): value is Record<string, JsonValue> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasType(value: JsonValue, type: NonNullable<StructuredSchema['type']>): boolean {
  switch (type) {
    case 'object':
      return isObject(value);
    case 'array':
      return Array.isArray(value);
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
  }
}
