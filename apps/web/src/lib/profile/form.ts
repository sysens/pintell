import {
  type AccountType,
  kindFitsAccountType,
  organizationKindSchema,
  PROFILE_COLLECTIONS,
  profileCollectionsFor,
  profileScalarFieldsFor,
  type ProfileRecord,
  type ProfileValue,
  vendorSectorSchema,
  type VendorCapability,
  type VendorProfile,
  type VendorProfileInput,
} from '@pintell/contracts';
import { z } from 'zod';

import { evidenceScalarsFor } from './evidence';
import {
  checkFields,
  EMPTY_FIELD,
  type FieldValue,
  fieldValueSchema,
  fromField,
  fromRecord,
  listEntries,
  toField,
  toRecord,
} from './fields';
import { keptRecordFields, ROW_ORIGIN, rowOrigin } from './rows';

export {
  EMPTY_FIELD,
  fieldIssue,
  fieldValueSchema,
  listEntries,
  type FieldIssue,
  type FieldValue,
} from './fields';
export { ROW_ORIGIN } from './rows';

/** A record collection's three explicit states: not declared, declared as none, or rows. */
export const COLLECTION_STATES = ['undeclared', 'none', 'rows'] as const;
export type CollectionState = (typeof COLLECTION_STATES)[number];

const collectionSchema = z.object({
  state: z.enum(COLLECTION_STATES),
  rows: z.array(z.record(z.string(), fieldValueSchema)).max(500),
});

/**
 * The editor's schema for an account of `accountType`: `currentYear` bounds
 * year fields, and the kind must belong to the account (a company is a firm
 * or a contractor, an expert an individual). Only the account's own fields
 * are checked; the other account's are not on the form. `evidence` holds the
 * documents behind each scalar, one id per line, as the record fields do.
 */
export function profileFormSchema(currentYear: number, accountType: AccountType) {
  return z
    .object({
      name: z.string().trim().min(1).max(200),
      kind: organizationKindSchema.or(z.literal('')),
      country: z.string().max(100),
      sectors: z.array(vendorSectorSchema).max(6),
      countries: z.array(z.string().min(1).max(100)).max(100),
      scalars: z.record(z.string(), fieldValueSchema),
      evidence: z.record(z.string(), fieldValueSchema),
      collections: z.record(z.string(), collectionSchema),
    })
    .superRefine((form, ctx) => {
      if (form.kind === '') {
        ctx.addIssue({ code: 'custom', path: ['kind'], message: 'required' });
      } else if (!kindFitsAccountType(form.kind, accountType)) {
        ctx.addIssue({ code: 'custom', path: ['kind'], message: 'account_type' });
      }
      const scalars = profileScalarFieldsFor(accountType);
      checkFields(scalars, form.scalars, ['scalars'], ctx, currentYear);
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
          checkFields(
            spec.fields,
            row,
            ['collections', spec.entity, 'rows', index],
            ctx,
            currentYear,
          );
        });
      }
    });
}

export type ProfileFormValues = z.infer<ReturnType<typeof profileFormSchema>>;

/** An empty row of a collection, for "add a row". */
export function emptyRow(entity: string): Record<string, FieldValue> {
  const spec = PROFILE_COLLECTIONS.find((collection) => collection.entity === entity);
  return Object.fromEntries((spec?.fields ?? []).map((field) => [field.key, EMPTY_FIELD]));
}

/**
 * The stored profile as the form of an account of `accountType`: an absent key
 * is "not declared", `[]` is "declared none". A stored record that holds
 * fields the editor no longer shows remembers where it came from, so saving
 * keeps those fields.
 */
export function toFormValues(profile: VendorProfile, accountType: AccountType): ProfileFormValues {
  const { scalars, collections, evidence } = profile.capability;
  return {
    name: profile.name,
    kind: profile.kind,
    country: profile.country ?? '',
    sectors: profile.sectors,
    countries: profile.countries,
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
  values: ProfileFormValues,
  stored: VendorProfile,
  accountType: AccountType,
): VendorCapability['evidence'] {
  const specs = evidenceScalarsFor(accountType);
  const keys = new Set(specs.map((spec) => spec.key));
  const evidence: Record<string, string[]> = Object.fromEntries(
    Object.entries(stored.capability.evidence ?? {}).filter(([key]) => !keys.has(key)),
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
 * Form values as `PUT /organization/profile` takes them. Values the editor
 * does not show (keys added later, by another client, the other account
 * type's, or a record's legacy fields) are kept, so saving this form never
 * erases what it cannot show.
 */
export function toProfileInput(
  values: ProfileFormValues,
  stored: VendorProfile,
  accountType: AccountType,
): VendorProfileInput {
  const scalarSpecs = profileScalarFieldsFor(accountType);
  const scalarKeys = new Set(scalarSpecs.map((spec) => spec.key));
  const scalars: Record<string, ProfileValue> = Object.fromEntries(
    Object.entries(stored.capability.scalars).filter(([key]) => !scalarKeys.has(key)),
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
    Object.entries(stored.capability.collections).filter(([entity]) => !entities.has(entity)),
  );
  for (const spec of collectionSpecs) {
    const collection = values.collections[spec.entity];
    if (collection === undefined || collection.state === 'undeclared') {
      continue;
    }
    const storedRows = stored.capability.collections[spec.entity] ?? [];
    collections[spec.entity] =
      collection.state === 'none'
        ? []
        : collection.rows.map((row) => ({
            ...keptRecordFields(spec, rowOrigin(row, storedRows)),
            ...fromRecord(spec.fields, row),
          }));
  }
  const evidence = evidenceInput(values, stored, accountType);
  return {
    name: values.name.trim(),
    kind: values.kind === '' ? stored.kind : values.kind,
    country: values.country === '' ? null : values.country,
    sectors: values.sectors,
    countries: values.countries,
    capability:
      evidence === undefined ? { scalars, collections } : { scalars, collections, evidence },
  };
}
