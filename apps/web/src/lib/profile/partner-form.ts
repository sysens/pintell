import type { PartnerInput } from '@pintell/api-client';
import { type Partner, partnerRelationshipSchema, type VendorCapability } from '@pintell/contracts';
import { z } from 'zod';

import {
  capabilityFormShape,
  checkCapability,
  toCapabilityInput,
  toCapabilityValues,
} from './capability-form';

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

/**
 * A JV partner's editor (M3 section H): who the partner is and how the firm
 * knows it, then its capability in the company profile's own fields, checked
 * by the same rules, so the engine reads a joint venture of the two alike.
 */
export function partnerFormSchema(currentYear: number) {
  return z
    .object({
      name: z.string().trim().min(1).max(200),
      country: z.string().max(100),
      relationship: partnerRelationshipSchema,
      ...capabilityFormShape,
    })
    .superRefine((form, ctx) => {
      checkCapability(form, ctx, currentYear, 'company');
    });
}

export type PartnerFormValues = z.infer<ReturnType<typeof partnerFormSchema>>;

/** A stored partner as the form, or an empty one ("prospective": nothing is known yet). */
export function toPartnerFormValues(partner: Partner | null): PartnerFormValues {
  return {
    name: partner?.name ?? '',
    country: partner?.country ?? '',
    relationship: partner?.relationship ?? 'prospective',
    ...toCapabilityValues(partner?.capability ?? EMPTY_CAPABILITY, 'company'),
  };
}

/**
 * Form values as `POST`/`PUT /organization/partners` take them. The stored
 * partner's values the form does not show are kept, as on the profile.
 */
export function toPartnerInput(values: PartnerFormValues, stored: Partner | null): PartnerInput {
  const country = values.country.trim();
  return {
    name: values.name.trim(),
    country: country === '' ? null : country,
    relationship: values.relationship,
    capability: toCapabilityInput(values, stored?.capability ?? EMPTY_CAPABILITY, 'company'),
  };
}

/** How much of a partner's record is declared, for its line in the list. */
export function partnerSummary(capability: VendorCapability): {
  projects: number;
  turnoverYears: number;
} {
  return {
    projects: capability.collections.contracts?.length ?? 0,
    turnoverYears: capability.collections.turnover?.length ?? 0,
  };
}
