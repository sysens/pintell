import type { OrganizationKind, VendorCapability } from '@pintell/contracts';

const KEY = 'country_of_incorporation';

/**
 * The country an organization gave as its country of registration when it
 * joined is the country of incorporation the profile's legal section asks for
 * again. While that field is blank the registration answer stands in for it, as
 * a declared value like any other: the eligibility gate still asks for the
 * certificate that proves it. An individual consultant's country is where they
 * live, not a citizenship, so it is not carried over.
 */
export function withRegisteredCountry(
  capability: VendorCapability,
  country: string | null,
  kind: OrganizationKind | null,
): VendorCapability {
  const registered = country?.trim() ?? '';
  const declared = capability.scalars[KEY];
  const blank =
    declared === undefined ||
    declared === null ||
    (typeof declared === 'string' && declared.trim() === '');
  if (kind === 'individual' || registered === '' || !blank) {
    return capability;
  }
  return { ...capability, scalars: { ...capability.scalars, [KEY]: registered } };
}
