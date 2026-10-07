import {
  type AccountType,
  kindFitsAccountType,
  organizationKindSchema,
  PROFILE_COLLECTIONS,
  vendorSectorSchema,
  type VendorProfile,
  type VendorProfileInput,
} from '@pintell/contracts';
import { z } from 'zod';

import {
  capabilityFormShape,
  checkCapability,
  toCapabilityInput,
  toCapabilityValues,
} from './capability-form';
import { EMPTY_FIELD, type FieldValue } from './fields';

export {
  type CapabilityFormValues,
  COLLECTION_STATES,
  type CollectionState,
} from './capability-form';
export {
  EMPTY_FIELD,
  fieldIssue,
  fieldValueSchema,
  listEntries,
  type FieldIssue,
  type FieldValue,
} from './fields';
export { ROW_ORIGIN } from './rows';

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
      ...capabilityFormShape,
    })
    .superRefine((form, ctx) => {
      if (form.kind === '') {
        ctx.addIssue({ code: 'custom', path: ['kind'], message: 'required' });
      } else if (!kindFitsAccountType(form.kind, accountType)) {
        ctx.addIssue({ code: 'custom', path: ['kind'], message: 'account_type' });
      }
      checkCapability(form, ctx, currentYear, accountType);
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
  return {
    name: profile.name,
    kind: profile.kind,
    country: profile.country ?? '',
    sectors: profile.sectors,
    countries: profile.countries,
    ...toCapabilityValues(profile.capability, accountType),
  };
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
  return {
    name: values.name.trim(),
    kind: values.kind === '' ? stored.kind : values.kind,
    country: values.country === '' ? null : values.country,
    sectors: values.sectors,
    countries: values.countries,
    capability: toCapabilityInput(values, stored.capability, accountType),
  };
}
