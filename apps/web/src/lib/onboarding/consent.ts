import { z } from 'zod';

/** An administrator's consent to one organization's data being processed. */
const consentSchema = z.object({ version: z.string(), acceptedAt: z.string() });
export type VendorDataConsent = z.infer<typeof consentSchema>;

/** The shape written before consents were kept per organization: one record naming it. */
const singleShape = z.object({
  vendorDataConsent: consentSchema.extend({ organizationId: z.string() }),
});

/** Consents by organization id; an entry that is not a consent reads as null. */
const keyedShape = z.object({
  vendorDataConsent: z.record(z.string(), consentSchema.nullable().catch(null)),
});

/**
 * Every consent on a user's private metadata, by organization id. Reads the
 * keyed shape (`vendorDataConsent[organizationId]`) and the single record
 * written before it (`vendorDataConsent: { organizationId, … }`).
 */
export function consentsOf(
  privateMetadata: object | null | undefined,
): Record<string, VendorDataConsent> {
  const single = singleShape.safeParse(privateMetadata ?? {});
  if (single.success) {
    const { organizationId, ...consent } = single.data.vendorDataConsent;
    return { [organizationId]: consent };
  }
  const keyed = keyedShape.safeParse(privateMetadata ?? {});
  const consents: Record<string, VendorDataConsent> = {};
  for (const [organizationId, consent] of Object.entries(
    keyed.success ? keyed.data.vendorDataConsent : {},
  )) {
    if (consent !== null) {
      consents[organizationId] = consent;
    }
  }
  return consents;
}

/**
 * A private metadata patch for Clerk, which deep-merges it and deletes keys set
 * to null. A `Record`, not an interface: Clerk's metadata type is an index signature.
 */
export type ConsentPatch = Record<'vendorDataConsent', Record<string, VendorDataConsent | null>>;

/**
 * The patch that records `consent` for one organization and keeps the others
 * (Clerk deep-merges metadata). A single record of the earlier shape is moved
 * under its own organization's key and its top-level fields cleared, so a
 * consent for a second organization no longer overwrites the first.
 */
export function consentPatch(
  privateMetadata: object | null | undefined,
  organizationId: string,
  consent: VendorDataConsent,
): ConsentPatch {
  const cleared: Record<string, null> = singleShape.safeParse(privateMetadata ?? {}).success
    ? { version: null, acceptedAt: null, organizationId: null }
    : {};
  return {
    vendorDataConsent: { ...cleared, ...consentsOf(privateMetadata), [organizationId]: consent },
  };
}
