import type { AccountType, VendorProfile } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { toFormValues, type ProfileFormValues } from '@/lib/profile/form';
import { renderWithIntl } from '@/testing/render';

import { ProfileScalars } from './profile-scalars';

const PROFILE: VendorProfile = {
  organizationId: 'org_1',
  name: 'Dilnoza Karimova',
  kind: 'individual',
  country: 'Uzbekistan',
  sectors: [],
  countries: [],
  capability: { scalars: { academic_degree_level: 2 }, collections: {} },
  updatedAt: null,
};

function Harness({ accountType }: { accountType: AccountType }) {
  const form = useForm<ProfileFormValues>({ defaultValues: toFormValues(PROFILE, accountType) });
  return (
    <FormProvider {...form}>
      <ProfileScalars accountType={accountType} disabled={false} />
    </FormProvider>
  );
}

describe('ProfileScalars', () => {
  it('asks an expert about the person, with the degree as a choice', () => {
    renderWithIntl(<Harness accountType="expert" />);
    expect(screen.getByRole('heading', { name: 'Qualifications and standing' })).toBeTruthy();
    const degree = screen.getByRole('combobox', { name: 'Highest completed degree' });
    expect(
      within(degree)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Not answered', 'No degree', 'Bachelor’s', 'Master’s', 'Doctorate (PhD)']);
    expect(within(degree).getByRole('option', { selected: true }).textContent).toBe('Master’s');
    expect(screen.getByLabelText('Years of professional experience')).toBeTruthy();
    expect(screen.queryByLabelText('Average annual turnover')).toBeNull();
  });

  it('keeps the company editor’s financial and legal standing', () => {
    renderWithIntl(<Harness accountType="company" />);
    expect(screen.getByRole('heading', { name: 'Financial and legal standing' })).toBeTruthy();
    expect(screen.getByLabelText('Average annual turnover')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Highest completed degree' })).toBeNull();
  });
});
