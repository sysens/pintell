import type { AccountType, VendorProfile } from '@pintell/contracts';
import { fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { toFormValues, type ProfileFormValues } from '@/lib/profile/form';
import { renderWithIntl } from '@/testing/render';
import { shownOption } from '@/testing/select';

import { ExpertScalars } from './profile-scalars';
import { ProfileSections } from './profile-sections';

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

function Harness({ accountType, children }: { accountType: AccountType; children: ReactNode }) {
  const form = useForm<ProfileFormValues>({ defaultValues: toFormValues(PROFILE, accountType) });
  return <FormProvider {...form}>{children}</FormProvider>;
}

// The company editor renders every M3 section at once into a cold jsdom.
describe('profile values', { timeout: 30_000 }, () => {
  it('asks an expert about the person, with the degree as a choice', () => {
    renderWithIntl(
      <Harness accountType="expert">
        <ExpertScalars disabled={false} />
      </Harness>,
    );
    expect(screen.getByRole('heading', { name: 'Qualifications and standing' })).toBeTruthy();
    expect(screen.getByLabelText('Years of professional experience')).toBeTruthy();
    expect(screen.queryByLabelText('Liquid assets or credit lines')).toBeNull();
    const degree = screen.getByRole('combobox', { name: 'Highest completed degree' });
    expect(shownOption(degree)).toBe('Master’s');
    fireEvent.keyDown(degree, { key: 'Enter' });
    const choices = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(choices.map((option) => option.textContent)).toEqual([
      'Not answered',
      'No degree',
      'Bachelor’s',
      'Master’s',
      'Doctorate (PhD)',
    ]);
    expect(choices.find((option) => option.textContent === 'Master’s')?.dataset.state).toBe(
      'checked',
    );
  });

  it('lays the company profile out in the M3 sections, each value with its priority', () => {
    renderWithIntl(
      <Harness accountType="company">
        <ProfileSections disabled={false} />
      </Harness>,
    );
    for (const name of [
      'A. Legal details',
      'B. Registration with bank portals',
      'C. Financial details',
      'D. Projects',
      'E. Staff',
      'G. Integrity and conflict of interest',
      'I. Working languages',
    ]) {
      expect(screen.getByRole('heading', { name, level: 2 })).toBeTruthy();
    }
    const legal = screen.getByRole('region', { name: 'A. Legal details' });
    expect(within(legal).getByLabelText('Date established').getAttribute('type')).toBe('date');
    expect(within(legal).getByLabelText('Former names').tagName).toBe('TEXTAREA');
    expect(within(legal).getByRole('group', { name: 'Core business' })).toBeTruthy();
    expect(within(legal).getAllByText('Required').length).toBeGreaterThan(5);
    const projects = screen.getByRole('region', { name: 'D. Projects' });
    expect(within(projects).getByRole('region', { name: 'Projects' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Highest completed degree' })).toBeNull();
    // A vocabulary field is a choice list; it opens last, as it hides the rest of the page.
    const ownership = within(legal).getByRole('combobox', { name: 'Ownership' });
    fireEvent.keyDown(ownership, { key: 'Enter' });
    expect(
      within(screen.getByRole('listbox')).getByRole('option', { name: 'Private (domestic)' }),
    ).toBeTruthy();
  });
});
