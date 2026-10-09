import { describe, expect, it } from 'vitest';

import { consentPatch, consentsOf, type VendorDataConsent } from './consent';

const FIRST: VendorDataConsent = { version: '2026-09', acceptedAt: '2026-09-29T08:00:00.000Z' };
const SECOND: VendorDataConsent = { version: '2026-09', acceptedAt: '2026-10-02T10:00:00.000Z' };

/** What Clerk stores after a patch: a deep merge in which null deletes the key. */
function deepMerge(target: object, patch: object): object {
  const merged: Record<string, object | string | number | boolean> = { ...target };
  for (const [key, value] of Object.entries(patch) as [string, object | string | null][]) {
    const current = merged[key];
    if (value === null) {
      Reflect.deleteProperty(merged, key);
    } else if (typeof value === 'object' && typeof current === 'object') {
      merged[key] = deepMerge(current, value);
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

describe('vendor data consent, per organization', () => {
  it('keeps the consent for the first organization when the user consents for a second', () => {
    const afterFirst = deepMerge({}, consentPatch({}, 'org_company', FIRST));
    const afterSecond = deepMerge(afterFirst, consentPatch(afterFirst, 'org_expert', SECOND));
    expect(consentsOf(afterSecond)).toEqual({ org_company: FIRST, org_expert: SECOND });
  });

  it('reads the single record written before consents were keyed', () => {
    const earlier = { vendorDataConsent: { ...FIRST, organizationId: 'org_company' } };
    expect(consentsOf(earlier)).toEqual({ org_company: FIRST });
  });

  it('moves the earlier single record under its organization instead of overwriting it', () => {
    const earlier = {
      vendorDataConsent: { ...FIRST, organizationId: 'org_company' },
      other: 'kept',
    };
    const stored = deepMerge(earlier, consentPatch(earlier, 'org_expert', SECOND));
    expect(stored).toEqual({
      vendorDataConsent: { org_company: FIRST, org_expert: SECOND },
      other: 'kept',
    });
  });

  it('reads nothing from metadata that holds no consent', () => {
    expect(consentsOf(null)).toEqual({});
    expect(consentsOf({ vendorDataConsent: 'yes' })).toEqual({});
    expect(consentsOf({ vendorDataConsent: { org_a: { version: 1 } } })).toEqual({});
  });
});
