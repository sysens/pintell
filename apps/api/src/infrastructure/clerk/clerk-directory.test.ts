import { describe, expect, it } from 'vitest';

import { onboardingOf } from './clerk-directory.js';

describe('onboardingOf (Clerk public metadata)', () => {
  it('reads what the web onboarding wrote, account type and consent included', () => {
    expect(
      onboardingOf({
        accountType: 'expert',
        kind: 'individual',
        country: 'Uzbekistan',
        consentedAt: '2026-09-29T08:00:00.000Z',
        consentVersion: '2026-09',
      }),
    ).toEqual({
      accountType: 'expert',
      kind: 'individual',
      country: 'Uzbekistan',
      consentedAt: '2026-09-29T08:00:00.000Z',
      consentVersion: '2026-09',
    });
  });

  it('keeps registrations made before account types', () => {
    expect(onboardingOf({ kind: 'contractor', country: 'Kazakhstan' })).toEqual({
      kind: 'contractor',
      country: 'Kazakhstan',
    });
  });

  it('reads an unfinished or tampered registration as not onboarded', () => {
    expect(onboardingOf(null)).toBeNull();
    expect(onboardingOf({ accountType: 'company' })).toBeNull();
    expect(
      onboardingOf({ accountType: 'company', kind: 'individual', country: 'Uzbekistan' }),
    ).toBeNull();
  });
});
