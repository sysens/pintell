import {
  countNodeSchema,
  DERIVED_RECORD_FIELDS,
  existsNodeSchema,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  recordFilterSchema,
  scalarNodeSchema,
} from '@pintell/contracts';
import { z } from 'zod';

/**
 * A name from a closed list, beside a free string for what the list does not
 * cover. The list steers the model to the profile's own names; the escape keeps
 * a criterion no profile field holds expressible, and the pipeline flags it
 * (`offVocabularyNames`) rather than forcing it onto a field that means
 * something else.
 */
function vocabularyWire(names: readonly string[], escape: string) {
  const free = z.string().min(1).max(64).describe(escape);
  const [first, ...rest] = [...new Set(names)];
  return first === undefined ? free : z.union([z.enum([first, ...rest]), free]);
}

/**
 * The profile's vocabulary as the model is offered it, read from the contracts'
 * lists so a profile field added there is offered here without a second edit.
 */
const scalarKeyWire = vocabularyWire(
  PROFILE_SCALAR_FIELDS.map((field) => field.key),
  "the requirement's own key, only when no declared value above fits",
);
const entityWire = vocabularyWire(
  PROFILE_COLLECTIONS.map((collection) => collection.entity),
  'a record kind in snake_case, only when no collection above fits',
);
const fieldWire = vocabularyWire(
  PROFILE_COLLECTIONS.flatMap((collection) => [
    ...collection.fields.map((field) => field.key),
    ...(DERIVED_RECORD_FIELDS[collection.entity] ?? []).map((field) => field.key),
  ]),
  'a field name in snake_case, only when no field above fits',
);
const filterWire = recordFilterSchema.extend({ field: fieldWire });
const whereWire = z.array(filterWire).max(10).optional();
const scalarWire = scalarNodeSchema.extend({ key: scalarKeyWire });
const countWire = countNodeSchema.extend({ entity: entityWire, where: whereWire });
const existsWire = existsNodeSchema.extend({ entity: entityWire, where: whereWire });

/**
 * The shape the model is asked to write. Built from the contracts grammar's own
 * leaf schemas, so the model can only be invited to write trees the engine
 * parses — the legacy schema said `type`/`field` while the engine read
 * `kind`/`key`, and every extraction would have been discarded.
 *
 * Structured outputs reject recursive schemas, so the recursive grammar is
 * unrolled to the depth the prompt allows: a combinator's children are leaves.
 *
 * `all` and `any` are one object whose `kind` is either word. They differ in
 * nothing else, the model writes the same JSON, and the API weighs every
 * object of a union (`grammarWeight`): a second copy bought nothing.
 */
const leafNode = z.discriminatedUnion('kind', [scalarWire, countWire, existsWire]);
const nodeLabel = z.string().max(300).optional();

export const expressionWireSchema = z.discriminatedUnion('kind', [
  scalarWire,
  countWire,
  existsWire,
  z.object({
    kind: z.enum(['all', 'any']),
    children: z.array(leafNode).min(1).max(20),
    label: nodeLabel,
  }),
  z.object({ kind: z.literal('not'), child: leafNode, label: nodeLabel }),
]);
