import {
  type AccountType,
  profileCollectionsFor,
  profileScalarFieldsFor,
  type ProfileRecord,
  type ProfileValue,
  type VendorCapability,
} from '@pintell/contracts';
import { z } from 'zod';

import { evidenceScalarsFor } from './evidence';
import {
  checkFields,
  EMPTY_FIELD,
  fieldValueSchema,
  fromField,
  fromRecord,
  listEntries,
  toField,
  toRecord,
} from './fields';
import { keptRecordFields, ROW_ORIGIN, rowOrigin } from './rows';

/** A record collection's three explicit states: not declared, declared as none, or rows. */
export const COLLECTION_STATES = ['undeclared', 'none', 'rows'] as const;
export type CollectionState = (typeof COLLECTION_STATES)[number];

const collectionSchema = z.object({
  state: z.enum(COLLECTION_STATES),
  rows: z.array(z.record(z.string(), fieldValueSchema)).max(500),
});

/**
 * The capability part of an editor's form, shared by the organization's own
 * profile and a JV partner's: single values, the documents behind each
 * (one id per line, as the record fields hold them) and record collections.
 */
export const capabilityFormShape = {
  scalars: z.record(z.string(), fieldValueSchema),
  evidence: z.record(z.string(), fieldValueSchema),
  collections: z.record(z.string(), collectionSchema),
};

export type CapabilityFormValues = z.infer<z.ZodObject<typeof capabilityFormShape>>;

/**
 * Adds an issue per invalid value of an account of `accountType`, and asks
 * for a row where a collection says "we have these" but lists none. Only the
 * account's own fields are checked; the other account's are not on the form.
 */
export function checkCapability(
  form: CapabilityFormValues,
  ctx: z.RefinementCtx,
  currentYear: number,
  accountType: AccountType,
): void {
  checkFields(profileScalarFieldsFor(accountType), form.scalars, ['scalars'], ctx, currentYear);
  for (const spec of profileCollectionsFor(accountType)) {
    const collection = form.collections[spec.entity];
    if (collection?.state !== 'rows') {
      continue;
    }
    if (collection.rows.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['collections', spec.entity, 'state'],
        message: 'rows',
      });
    }
    collection.rows.forEach((row, index) => {
      checkFields(spec.fields, row, ['collections', spec.entity, 'rows', index], ctx, currentYear);
    });
  }
}

/**
 * A stored capability as form values: an absent key is "not declared", `[]`
 * is "declared none". A stored record that holds fields the editor no longer
 * shows remembers where it came from, so saving keeps those fields.
 */
export function toCapabilityValues(
  capability: VendorCapability,
  accountType: AccountType,
): CapabilityFormValues {
  const { scalars, collections, evidence } = capability;
  return {
    scalars: Object.fromEntries(
      profileScalarFieldsFor(accountType).map((spec) => [
        spec.key,
        toField(spec.kind, scalars[spec.key]),
      ]),
    ),
    evidence: Object.fromEntries(
      evidenceScalarsFor(accountType).map((spec) => [
        spec.key,
        toField('evidence', evidence?.[spec.key]),
      ]),
    ),
    collections: Object.fromEntries(
      profileCollectionsFor(accountType).map((spec) => {
        const rows = collections[spec.entity];
        const state: CollectionState =
          rows === undefined ? 'undeclared' : rows.length === 0 ? 'none' : 'rows';
        return [
          spec.entity,
          {
            state,
            rows: (rows ?? []).map((row, index) => {
              const record = toRecord(spec.fields, row);
              return Object.keys(keptRecordFields(spec, row)).length === 0
                ? record
                : { ...record, [ROW_ORIGIN]: { value: String(index), currency: '' } };
            }),
          },
        ];
      }),
    ),
  };
}

/** Scalar evidence as the API takes it: the form's own keys replaced, any other key kept. */
function evidenceInput(
  values: CapabilityFormValues,
  stored: VendorCapability,
  accountType: AccountType,
): VendorCapability['evidence'] {
  const specs = evidenceScalarsFor(accountType);
  const keys = new Set(specs.map((spec) => spec.key));
  const evidence: Record<string, string[]> = Object.fromEntries(
    Object.entries(stored.evidence ?? {}).filter(([key]) => !keys.has(key)),
  );
  for (const spec of specs) {
    const ids = listEntries(values.evidence[spec.key]?.value ?? '');
    if (ids.length > 0) {
      evidence[spec.key] = ids;
    }
  }
  return Object.keys(evidence).length === 0 ? undefined : evidence;
}

/**
 * Form values as the API stores a capability. Values the editor does not
 * show (keys added later, by another client, the other account type's, or a
 * record's legacy fields) are kept, so saving never erases what the form
 * cannot show.
 */
export function toCapabilityInput(
  values: CapabilityFormValues,
  stored: VendorCapability,
  accountType: AccountType,
): VendorCapability {
  const scalarSpecs = profileScalarFieldsFor(accountType);
  const scalarKeys = new Set(scalarSpecs.map((spec) => spec.key));
  const scalars: Record<string, ProfileValue> = Object.fromEntries(
    Object.entries(stored.scalars).filter(([key]) => !scalarKeys.has(key)),
  );
  for (const spec of scalarSpecs) {
    const value = fromField(spec.kind, values.scalars[spec.key] ?? EMPTY_FIELD);
    if (value !== undefined) {
      scalars[spec.key] = value;
    }
  }
  const collectionSpecs = profileCollectionsFor(accountType);
  const entities = new Set(collectionSpecs.map((spec) => spec.entity));
  const collections: Record<string, ProfileRecord[]> = Object.fromEntries(
    Object.entries(stored.collections).filter(([entity]) => !entities.has(entity)),
  );
  for (const spec of collectionSpecs) {
    const collection = values.collections[spec.entity];
    if (collection === undefined || collection.state === 'undeclared') {
      continue;
    }
    const storedRows = stored.collections[spec.entity] ?? [];
    collections[spec.entity] =
      collection.state === 'none'
        ? []
        : collection.rows.map((row) => ({
            ...keptRecordFields(spec, rowOrigin(row, storedRows)),
            ...fromRecord(spec.fields, row),
          }));
  }
  const evidence = evidenceInput(values, stored, accountType);
  return evidence === undefined ? { scalars, collections } : { scalars, collections, evidence };
}
