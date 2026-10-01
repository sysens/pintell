import { describe, expect, it } from 'vitest';

import {
  onboardingAccountType,
  organizationOnboardingSchema,
  partialOrganizationOnboardingSchema,
} from './onboarding.js';

describe('organizationOnboardingSchema', () => {
  it('reads an expert registration with its consent', () => {
    const parsed = organizationOnboardingSchema.parse({
      accountType: 'expert',
      kind: 'individual',
      country: 'Uzbekistan',
      consentedAt: '2026-09-29T08:00:00.000Z',
      consentVersion: '2026-09',
      unrelated: 'ignored',
    });
    expect(parsed).toEqual({
      accountType: 'expert',
      kind: 'individual',
      country: 'Uzbekistan',
      consentedAt: '2026-09-29T08:00:00.000Z',
      consentVersion: '2026-09',
    });
    expect(onboardingAccountType(parsed)).toBe('expert');
  });

  it('accepts a registration made before account types, deriving the type', () => {
    const parsed = organizationOnboardingSchema.parse({ kind: 'firm', country: 'Kazakhstan' });
    expect(onboardingAccountType(parsed)).toBe('company');
  });

  it('refuses a kind that contradicts the account type', () => {
    expect(
      organizationOnboardingSchema.safeParse({
        accountType: 'company',
        kind: 'individual',
        country: 'Uzbekistan',
      }).success,
    ).toBe(false);
    expect(
      organizationOnboardingSchema.safeParse({
        accountType: 'expert',
        kind: 'contractor',
        country: 'Uzbekistan',
      }).success,
    ).toBe(false);
  });

  it('lets a page read what an unfinished registration already chose', () => {
    expect(partialOrganizationOnboardingSchema.parse({ accountType: 'company' })).toEqual({
      accountType: 'company',
    });
    expect(partialOrganizationOnboardingSchema.safeParse({ accountType: 'robot' }).success).toBe(
      false,
    );
  });
});
