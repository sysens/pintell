import type { EvidenceDocument } from '@pintell/contracts';
import { fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { describe, expect, it } from 'vitest';

import { EMPTY_FIELD, type ProfileFormValues } from '@/lib/profile/form';
import { renderWithIntl } from '@/testing/render';
import { chooseOption, shownOption } from '@/testing/select';

import { EvidenceDocumentsProvider } from './evidence-context';
import { ProfileField } from './profile-field';
import { useVocabularyLabels } from './use-profile-labels';

const VALUES: ProfileFormValues = {
  name: 'Navoiy Muhandislik MChJ',
  kind: 'firm',
  country: '',
  sectors: [],
  countries: [],
  scalars: {
    ownership_type: EMPTY_FIELD,
    core_business: { value: 'supervision', currency: '' },
  },
  evidence: { date_established: { value: 'gone', currency: '' }, registration_number: EMPTY_FIELD },
  collections: {},
};

function Value({ name }: { name: `scalars.${string}.value` | `evidence.${string}.value` }) {
  const value = useWatch<ProfileFormValues>({ name });
  return <output data-testid="value">{JSON.stringify(value)}</output>;
}

function Harness({ children }: { children: ReactNode }) {
  const form = useForm<ProfileFormValues>({ defaultValues: VALUES });
  return <FormProvider {...form}>{children}</FormProvider>;
}

function Ownership() {
  const { vocabulary } = useVocabularyLabels();
  return (
    <ProfileField
      base="scalars.ownership_type"
      kind="code"
      id="ownership"
      label="Ownership"
      options={vocabulary('ownership_types')}
      disabled={false}
    />
  );
}

const DOCUMENTS: EvidenceDocument[] = [
  {
    id: 'd1',
    evidenceType: 'registration_certificate',
    label: 'State registration certificate',
    filename: 'certificate.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1000,
    status: 'stored',
    issuedOn: '2009-04-12',
    createdAt: '2026-10-01T08:00:00Z',
  },
  {
    id: 'd2',
    evidenceType: 'charter',
    label: null,
    filename: 'charter.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1000,
    status: 'awaiting_upload',
    issuedOn: null,
    createdAt: '2026-10-01T08:00:00Z',
  },
];

describe('ProfileField by kind', () => {
  it('offers one code of a vocabulary by its label and stores the code', () => {
    renderWithIntl(
      <Harness>
        <Ownership />
        <Value name="scalars.ownership_type.value" />
      </Harness>,
    );
    const select = screen.getByRole('combobox', { name: 'Ownership' });
    expect(shownOption(select)).toBe('Not answered');
    chooseOption(select, '100% state-owned');
    expect(screen.getByTestId('value').textContent).toBe('"state_100"');
    expect(shownOption(select)).toBe('100% state-owned');
  });

  it('checks several codes and writes them one per line', () => {
    renderWithIntl(
      <Harness>
        <ProfileField
          base="scalars.core_business"
          kind="codes"
          vocabulary="core_business_types"
          id="core"
          label="Core business"
          disabled={false}
        />
        <Value name="scalars.core_business.value" />
      </Harness>,
    );
    const group = screen.getByRole('group', { name: 'Core business' });
    expect(within(group).getByText('1 chosen')).toBeTruthy();
    expect(within(group).getByRole('checkbox', { name: 'Construction supervision' })).toBeTruthy();
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Design institute' }));
    expect(screen.getByTestId('value').textContent).toBe('"supervision\\ndesign_institute"');
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Construction supervision' }));
    expect(screen.getByTestId('value').textContent).toBe('"design_institute"');
  });

  it('picks only stored evidence documents and lets a lost one be unchecked', () => {
    renderWithIntl(
      <EvidenceDocumentsProvider value={DOCUMENTS}>
        <Harness>
          <ProfileField
            base="evidence.date_established"
            kind="evidence"
            id="evidence"
            label="Evidence documents"
            disabled={false}
          />
          <Value name="evidence.date_established.value" />
        </Harness>
      </EvidenceDocumentsProvider>,
    );
    const group = screen.getByRole('group', { name: 'Evidence documents' });
    expect(within(group).queryByRole('checkbox', { name: /charter/ })).toBeNull();
    expect(within(group).getByText('Registration certificate · 12 April 2009')).toBeTruthy();
    fireEvent.click(
      within(group).getByRole('checkbox', { name: /State registration certificate/ }),
    );
    fireEvent.click(
      within(group).getByRole('checkbox', { name: 'A document that is no longer stored' }),
    );
    expect(screen.getByTestId('value').textContent).toBe('"d1"');
  });

  it('asks for a stored document first when there is none', () => {
    renderWithIntl(
      <Harness>
        <ProfileField
          base="evidence.registration_number"
          kind="evidence"
          id="evidence"
          label="Evidence documents"
          disabled={false}
        />
      </Harness>,
    );
    expect(screen.getByText(/No stored documents yet/)).toBeTruthy();
  });
});
