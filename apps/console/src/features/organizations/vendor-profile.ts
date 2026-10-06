import {
  type AccountType,
  PROFILE_COLLECTIONS,
  profileCollectionsFor,
  profileScalarFieldsFor,
  type ProfileFieldKind,
  type ProfileRecord,
  type ProfileValue,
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
  | { readonly type: 'money'; readonly amount: number; readonly currency: string }
  | { readonly type: 'flag'; readonly value: boolean };

export interface ScalarEntry {
  readonly key: string;
  /** Null for a key the current editor no longer offers. */
  readonly kind: ProfileFieldKind | null;
  /** Null when not declared: an absent key or a stored null. */
  readonly value: ShownValue | null;
}

export type CollectionState = 'undeclared' | 'none' | 'rows';

export interface CollectionEntry {
  readonly entity: string;
  readonly state: CollectionState;
  /** The editor's fields, or the keys the stored records use for an unknown entity. */
  readonly fields: readonly { readonly key: string; readonly kind: ProfileFieldKind | null }[];
  readonly records: ProfileRecord[];
}

export function showValue(
  value: ProfileValue | undefined,
  kind: ProfileFieldKind | null,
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
    return value.trim() === '' ? null : { type: 'text', text: value };
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? null : { type: 'text', text: value.join(', ') };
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
  return {
    fields: specs.map((spec) => ({
      key: spec.key,
      kind: spec.kind,
      value: showValue(capability.scalars[spec.key], spec.kind),
    })),
    others: Object.entries(capability.scalars)
      .filter(([key, value]) => !offered.has(key) && value !== null)
      .map(([key, value]) => ({ key, kind: null, value: showValue(value, null) })),
  };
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
