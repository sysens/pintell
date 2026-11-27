import type { StructuredSchema } from './structured-schema.js';

/** A definition that is one value: a string, a number, an enum. */
function isLeaf(node: StructuredSchema): boolean {
  return (
    node.$ref === undefined &&
    node.properties === undefined &&
    node.items === undefined &&
    node.anyOf === undefined &&
    node.allOf === undefined
  );
}

function mapRecord(
  record: Record<string, StructuredSchema>,
  map: (node: StructuredSchema) => StructuredSchema,
): Record<string, StructuredSchema> {
  return Object.fromEntries(Object.entries(record).map(([name, node]) => [name, map(node)]));
}

/**
 * Every `$ref` to a leaf definition replaced by the leaf itself. Zod names
 * each schema instance it meets twice, a bare `z.string()` included, and the
 * API weighs a definition on top of what it holds (`grammarWeight`): for a
 * leaf that is weight and nothing shared. Objects, arrays and unions stay
 * shared, so what is long is still written once.
 */
export function inlineLeaves(root: StructuredSchema): StructuredSchema {
  const definitions = root.$defs ?? {};
  const leaves = new Map(
    Object.entries(definitions)
      .filter(([, node]) => isLeaf(node))
      .map(([name, node]) => [`#/$defs/${name}`, node]),
  );
  if (leaves.size === 0) {
    return root;
  }
  const rewrite = (node: StructuredSchema): StructuredSchema => {
    const leaf = node.$ref === undefined ? undefined : leaves.get(node.$ref);
    if (leaf !== undefined) {
      return { ...leaf };
    }
    const out: StructuredSchema = { ...node };
    if (node.properties !== undefined) {
      out.properties = mapRecord(node.properties, rewrite);
    }
    if (node.items !== undefined) {
      out.items = rewrite(node.items);
    }
    if (node.anyOf !== undefined) {
      out.anyOf = node.anyOf.map(rewrite);
    }
    if (node.allOf !== undefined) {
      out.allOf = node.allOf.map(rewrite);
    }
    return out;
  };
  const shared = Object.fromEntries(
    Object.entries(definitions).filter(([, node]) => !isLeaf(node)),
  );
  const out = rewrite({ ...root, $defs: {} });
  if (Object.keys(shared).length === 0) {
    delete out.$defs;
  } else {
    out.$defs = mapRecord(shared, rewrite);
  }
  return out;
}
