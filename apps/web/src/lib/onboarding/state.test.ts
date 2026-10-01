import { describe, expect, it } from 'vitest';

import { accountTypeOfMetadata, onboardingState, onboardingStep } from './state';

const CONSENT = { consentedAt: '2026-09-29T08:00:00.000Z', consentVersion: '2026-09' };

describe('onboardingState (access check)', () => {
  it('counts an expert as submitted once the country and consent are recorded', () => {
    expect(
      onboardingState({
        accountType: 'expert',
        kind: 'individual',
        country: 'Uzbekistan',
        ...CONSENT,
      }),
    ).toEqual({ accountType: 'expert', submitted: true });
  });

  it('counts a company as submitted with its kind, country and consent', () => {
    expect(
      onboardingState({ accountType: 'company', kind: 'firm', country: 'Uzbekistan', ...CONSENT }),
    ).toEqual({ accountType: 'company', submitted: true });
    expect(
      onboardingState({ accountType: 'company', kind: 'firm', country: 'Uzbekistan' }),
    ).toEqual({ accountType: 'company', submitted: false });
  });

  it('keeps registrations made before account types as submitted companies', () => {
    expect(onboardingState({ kind: 'contractor', country: 'Tajikistan' })).toEqual({
      accountType: 'company',
      submitted: true,
    });
  });

  it('reads an unfinished or empty registration as not submitted', () => {
    expect(onboardingState({})).toEqual({ accountType: null, submitted: false });
    expect(onboardingState(null)).toEqual({ accountType: null, submitted: false });
    expect(onboardingState({ accountType: 'company' })).toEqual({
      accountType: 'company',
      submitted: false,
    });
    expect(
      onboardingState({ accountType: 'company', kind: 'individual', country: 'Uzbekistan' }),
    ).toEqual({ accountType: 'company', submitted: false });
  });

  it('gives the browser menus a company until onboarding says expert', () => {
    expect(accountTypeOfMetadata(undefined)).toBe('company');
    expect(accountTypeOfMetadata({ kind: 'individual' })).toBe('expert');
  });
});

describe('onboardingStep', () => {
  const unfinishedCompany = { accountType: 'company', submitted: false } as const;
  const doneCompany = { accountType: 'company', submitted: true } as const;
  const expert = { accountType: 'expert', submitted: true } as const;

  it('asks "company or expert?" first', () => {
    expect(onboardingStep(null, null)).toBe('choice');
  });

  it('follows the chosen type', () => {
    expect(onboardingStep(null, 'company')).toBe('company-create');
    expect(onboardingStep(null, 'expert')).toBe('expert');
  });

  it('finishes an unfinished company registration before anything else', () => {
    expect(onboardingStep(unfinishedCompany, null)).toBe('company-details');
    expect(onboardingStep(unfinishedCompany, 'expert')).toBe('company-details');
  });

  it('lets a registered account start another one', () => {
    expect(onboardingStep(doneCompany, null)).toBe('choice');
    expect(onboardingStep(expert, 'company')).toBe('company-create');
  });
});
