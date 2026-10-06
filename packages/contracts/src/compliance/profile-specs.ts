import type { AccountType } from '../enums/account.js';
import { PROFILE_COLLECTIONS } from './profile-collections.js';
import { PROFILE_SCALAR_FIELDS } from './profile-fields.js';
import type {
  ProfileAudience,
  ProfileCollectionSpec,
  ProfileFieldSpec,
  ProfileScalarSpec,
} from './vendor-profile.js';

/** Whether an editor for `type` offers something meant for `audience`. */
export function appliesToAccount(audience: ProfileAudience, type: AccountType): boolean {
  return audience === 'both' || audience === type;
}

function editorScalars(type: AccountType): readonly ProfileScalarSpec[] {
  return PROFILE_SCALAR_FIELDS.filter(
    (spec) => spec.legacy !== true && appliesToAccount(spec.appliesTo, type),
  );
}

/** Legacy fields drop out of the editor; the form keeps their stored values on save. */
function editorCollections(type: AccountType): readonly ProfileCollectionSpec[] {
  return PROFILE_COLLECTIONS.filter(
    (spec) => spec.legacy !== true && appliesToAccount(spec.appliesTo, type),
  ).map((spec) => ({ ...spec, fields: spec.fields.filter((field) => field.legacy !== true) }));
}

const SCALARS_BY_TYPE: Readonly<Record<AccountType, readonly ProfileScalarSpec[]>> = {
  company: editorScalars('company'),
  expert: editorScalars('expert'),
};

const COLLECTIONS_BY_TYPE: Readonly<Record<AccountType, readonly ProfileCollectionSpec[]>> = {
  company: editorCollections('company'),
  expert: editorCollections('expert'),
};

/** The single values an account of `type` declares, in editor order (a stable array). */
export function profileScalarFieldsFor(type: AccountType): readonly ProfileScalarSpec[] {
  return SCALARS_BY_TYPE[type];
}

/** The record collections an account of `type` declares, in editor order (a stable array). */
export function profileCollectionsFor(type: AccountType): readonly ProfileCollectionSpec[] {
  return COLLECTIONS_BY_TYPE[type];
}

/**
 * Record fields a criterion may filter on that nobody enters: the engine
 * derives them from stored ones (`lead` is true for a sole consultant or a JV
 * lead, from `firm_role`). Offered to the extraction model and counted as
 * evaluable; never shown in the editor.
 */
export const DERIVED_RECORD_FIELDS: Readonly<Record<string, readonly ProfileFieldSpec[]>> = {
  contracts: [{ key: 'lead', kind: 'boolean' }],
};

/** The spec of a collection field, legacy fields included (what the engine and the prompt read). */
export function collectionField(entity: string, key: string): ProfileFieldSpec | undefined {
  return PROFILE_COLLECTIONS.find((spec) => spec.entity === entity)?.fields.find(
    (field) => field.key === key,
  );
}
