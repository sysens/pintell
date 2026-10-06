import {
  type AccountType,
  PROFILE_COLLECTIONS,
  PROFILE_SECTIONS,
  profileCollectionsFor,
  profileScalarFieldsFor,
  type ProfileFieldKind,
  type ProfileRecord,
  type ProfileSection,
  type ProfileValue,
  type ProfileVocabularyName,
  type VendorCapability,
} from '@pintell/contracts';

/*
 * The declared profile as the console lays it out: the fields of the account's own web
 * editor (a company's or an expert's) in the editor's order, each declared or not, then
 * anything else stored under the profile (keys an older editor, or the other account
 * type's, offered), so an operator sees every declaration and never a value the vendor
 * did not make.
 */

/** A value ready to print: its shape decides the formatter, not the field's intended kind. */
export type ShownValue =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'number'; readonly value: number }
  | { readonly type: 'year'; readonly value: number }
  | { readonly type: 'date'; readonly value: string }
  | { readonly type: 'money'; readonly amount: number; readonly currency: string }
  | { readonly type: 'flag'; readonly value: boolean }
  /** Codes of a vocabulary, printed by their labels. */
  | {
      readonly type: 'codes';
      readonly vocabulary: ProfileVocabularyName;
      readonly codes: readonly string[];
    }
  /** Evidence document ids: the operator reads how many back the fact. */
  | { readonly type: 'documents'; readonly count: number };

/** The parts of a field spec that decide how its value prints. */
export interface ShownField {
  readonly key: string;
  readonly kind: ProfileFieldKind | null;
  readonly vocabulary?: ProfileVocabularyName | undefined;
}

export interface ScalarEntry extends ShownField {
  /** Null when not declared: an absent key or a stored null. */
  readonly value: ShownValue | null;
  /** The M3 section the editor files it under; null for a key the editor no longer offers. */
  readonly section: ProfileSection | null;
  /** How many evidence documents back it (`capability.evidence[key]`). */
  readonly evidence: number;
}

export type CollectionState = 'undeclared' | 'none' | 'rows';

export interface CollectionEntry {
  readonly entity: string;
  readonly state: CollectionState;
  /** The editor's fields, or the keys the stored records use for an unknown entity. */
  readonly fields: readonly ShownField[];
  readonly records: ProfileRecord[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function showValue(
  value: ProfileValue | undefined,
  kind: ProfileFieldKind | null,
  vocabulary?: ProfileVocabularyName,
): ShownValue | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean') {
    return { type: 'flag', value };
  }
  if (typeof value === 'number') {
    return kind === 'year' ? { type: 'year', value } : { type: 'number', value };
  }
  if (typeof value === 'string') {
    if (value.trim() === '') {
      return null;
    }
    if (kind === 'date' && ISO_DATE.test(value)) {
      return { type: 'date', value };
    }
    return kind === 'code' && vocabulary !== undefined
      ? { type: 'codes', vocabulary, codes: [value] }
      : { type: 'text', text: value };
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return null;
    }
    if (kind === 'evidence') {
      return { type: 'documents', count: value.length };
    }
    return kind === 'codes' && vocabulary !== undefined
      ? { type: 'codes', vocabulary, codes: value }
      : { type: 'text', text: value.join(', ') };
  }
  return { type: 'money', amount: value.amount, currency: value.currency };
}

export function scalarEntries(
  capability: VendorCapability,
  accountType: AccountType,
): {
  fields: ScalarEntry[];
  others: ScalarEntry[];
} {
  const specs = profileScalarFieldsFor(accountType);
  const offered = new Set(specs.map((spec) => spec.key));
  const evidence = (key: string): number => capability.evidence?.[key]?.length ?? 0;
  return {
    fields: specs.map((spec) => ({
      key: spec.key,
      kind: spec.kind,
      vocabulary: spec.vocabulary,
      value: showValue(capability.scalars[spec.key], spec.kind, spec.vocabulary),
      section: spec.section ?? 'other',
      evidence: evidence(spec.key),
    })),
    others: Object.entries(capability.scalars)
      .filter(([key, value]) => !offered.has(key) && value !== null)
      .map(([key, value]) => ({
        key,
        kind: null,
        value: showValue(value, null),
        section: null,
        evidence: evidence(key),
      })),
  };
}

/** A company's values grouped by M3 section, in section order; empty sections left out. */
export function scalarSections(
  fields: readonly ScalarEntry[],
): { section: ProfileSection; fields: ScalarEntry[] }[] {
  return PROFILE_SECTIONS.map((section) => ({
    section,
    fields: fields.filter((entry) => (entry.section ?? 'other') === section),
  })).filter((group) => group.fields.length > 0);
}

function stateOf(records: readonly ProfileRecord[] | undefined): CollectionState {
  if (records === undefined) {
    return 'undeclared';
  }
  return records.length === 0 ? 'none' : 'rows';
}

/** Keys the records of an entity the editor does not know use, in first-seen order. */
function recordKeys(records: readonly ProfileRecord[]): string[] {
  const keys = new Set<string>();
  for (const record of records) {
    for (const key of Object.keys(record)) {
      keys.add(key);
    }
  }
  return [...keys];
}

export function collectionEntries(
  capability: VendorCapability,
  accountType: AccountType,
): CollectionEntry[] {
  const specs = profileCollectionsFor(accountType);
  const known = specs.map((spec) => {
    const records = capability.collections[spec.entity];
    return {
      entity: spec.entity,
      state: stateOf(records),
      fields: spec.fields,
      records: records ?? [],
    };
  });
  const offered = new Set(specs.map((spec) => spec.entity));
  const others = Object.entries(capability.collections)
    .filter(([entity]) => !offered.has(entity))
    .map(([entity, records]) => ({
      entity,
      state: stateOf(records),
      // The other account type's collection keeps its fields; an unknown one shows its keys.
      fields:
        PROFILE_COLLECTIONS.find((spec) => spec.entity === entity)?.fields ??
        recordKeys(records).map((key) => ({ key, kind: null })),
      records,
    }));
  return [...known, ...others];
}

export interface DeclaredCounts {
  readonly values: number;
  readonly valueTotal: number;
  readonly collections: number;
  readonly collectionTotal: number;
}

/** How much of the editor is filled in (legacy admin "values/records declared"). */
export function declaredCounts(
  capability: VendorCapability,
  accountType: AccountType,
): DeclaredCounts {
  const { fields } = scalarEntries(capability, accountType);
  const collections = collectionEntries(capability, accountType).slice(
    0,
    profileCollectionsFor(accountType).length,
  );
  return {
    values: fields.filter((entry) => entry.value !== null).length,
    valueTotal: fields.length,
    collections: collections.filter((entry) => entry.state !== 'undeclared').length,
    collectionTotal: collections.length,
  };
}
