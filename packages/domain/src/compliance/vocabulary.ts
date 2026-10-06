import {
  DERIVED_RECORD_FIELDS,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  type ExpressionNode,
  type RecordFilter,
} from '@pintell/contracts';

/**
 * The names a requirement tree may use and still be answered by a profile:
 * the scalar keys, collection entities and record fields the profile editor
 * offers. Built from the contracts' own lists, so a field added there is
 * evaluable here without a second edit.
 *
 * A tree naming anything else is not wrong — the tender may ask for what no
 * profile field holds — but the engine can only ever answer it `unknown`, and
 * only the vendor's own declaration can settle it. Such rows are flagged, and
 * the share of verified rows that are fully evaluable is reported per run.
 */
export interface ProfileVocabulary {
  readonly scalars: ReadonlySet<string>;
  /** Entity → the fields its records carry. */
  readonly entities: ReadonlyMap<string, ReadonlySet<string>>;
}

/** The parts of the profile specs the vocabulary reads; the specs carry more. */
interface NamedField {
  readonly key: string;
}

interface NamedCollection {
  readonly entity: string;
  readonly fields: readonly NamedField[];
}

export function profileVocabulary(
  scalars: readonly NamedField[] = PROFILE_SCALAR_FIELDS,
  collections: readonly NamedCollection[] = PROFILE_COLLECTIONS,
  derived: Readonly<Record<string, readonly NamedField[]>> = DERIVED_RECORD_FIELDS,
): ProfileVocabulary {
  return {
    scalars: new Set(scalars.map((field) => field.key)),
    entities: new Map(
      collections.map((collection) => [
        collection.entity,
        new Set(
          [...collection.fields, ...(derived[collection.entity] ?? [])].map((field) => field.key),
        ),
      ]),
    ),
  };
}

/** The profile's vocabulary as the contracts declare it now. */
export const PROFILE_VOCABULARY: ProfileVocabulary = profileVocabulary();

function filterNames(
  entity: string,
  where: readonly RecordFilter[] | undefined,
  vocabulary: ProfileVocabulary,
): string[] {
  const fields = vocabulary.entities.get(entity);
  if (fields === undefined) {
    return [entity];
  }
  return (where ?? [])
    .filter((filter) => !fields.has(filter.field))
    .map((filter) => `${entity}.${filter.field}`);
}

/**
 * The names in a tree the profile does not offer — `scalar key`, `entity` or
 * `entity.field` — in tree order, each once. Empty means the engine can decide
 * the tree from a profile alone.
 */
export function offVocabularyNames(
  node: ExpressionNode,
  vocabulary: ProfileVocabulary = PROFILE_VOCABULARY,
): string[] {
  const names = new Set<string>();
  const walk = (current: ExpressionNode): void => {
    switch (current.kind) {
      case 'scalar':
        if (!vocabulary.scalars.has(current.key)) {
          names.add(current.key);
        }
        return;
      case 'count':
      case 'exists':
        filterNames(current.entity, current.where, vocabulary).forEach((name) => names.add(name));
        return;
      case 'all':
      case 'any':
        current.children.forEach(walk);
        return;
      case 'not':
        walk(current.child);
        return;
    }
  };
  walk(node);
  return [...names];
}
