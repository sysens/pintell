import type { ExpertSearchPosition } from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl as renderIntl } from '@/testing/render';

import { RequirementsConfirmation } from './requirements-confirmation';
import { POSITION } from './testing/position-fixtures';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));
vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const confirmRequirements =
  vi.fn<(searchId: string, positionId: string, body: object) => Promise<object>>();

function renderWithIntl(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return renderIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const AS_READ = {
  generalExperienceYears: 15,
  specificExperienceYears: 10,
  specificExperience: null,
  similarAssignments: 2,
  similarAssignmentYears: 2,
  education: 'MSc in Civil Engineering',
  languageRequirements: 'Fluent English',
};

describe('confirming what a position asks', () => {
  beforeEach(() => {
    confirmRequirements.mockReset();
    confirmRequirements.mockResolvedValue({});
    apiStub.client = { organization: { expertSearches: { confirmRequirements } } };
  });

  it('confirms the requirements as read in one click', async () => {
    renderWithIntl(<RequirementsConfirmation searchId="es_1" position={POSITION} />);
    expect(screen.getByText(/Not confirmed yet/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => {
      expect(confirmRequirements).toHaveBeenCalledWith('es_1', 'p1', AS_READ);
    });
  });

  it('sends a correction, an emptied field as nothing stated', async () => {
    renderWithIntl(<RequirementsConfirmation searchId="es_1" position={POSITION} />);
    fireEvent.click(screen.getByRole('button', { name: 'Correct' }));
    fireEvent.change(screen.getByLabelText('Years in total'), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText('Languages and region'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and confirm' }));
    await waitFor(() => {
      expect(confirmRequirements).toHaveBeenCalledWith('es_1', 'p1', {
        ...AS_READ,
        generalExperienceYears: 20,
        languageRequirements: null,
      });
    });
  });

  it('refuses a figure out of range before asking the API', () => {
    renderWithIntl(<RequirementsConfirmation searchId="es_1" position={POSITION} />);
    fireEvent.click(screen.getByRole('button', { name: 'Correct' }));
    fireEvent.change(screen.getByLabelText('Years in total'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and confirm' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Check the figures/u);
    expect(confirmRequirements).not.toHaveBeenCalled();
  });

  it('says who confirmed it, when, and that it was corrected', () => {
    const confirmed: ExpertSearchPosition = {
      ...POSITION,
      confirmation: {
        confirmedAt: '2026-12-04T09:00:00.000Z',
        confirmedBy: 'Aziza Karimova',
        edited: true,
        asRead: AS_READ,
      },
    };
    renderWithIntl(<RequirementsConfirmation searchId="es_1" position={confirmed} />);
    expect(screen.getByText(/Confirmed .+ by Aziza Karimova\./u)).toBeTruthy();
    expect(screen.getByText(/Corrected by hand/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });
});
