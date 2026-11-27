import type { ExpertLookupResponse } from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl as renderIntl } from '@/testing/render';

import { ExpertLookupPanel } from './expert-lookup';
import { partialDate } from './expert-lookup-parts';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));
vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const requestLookup = vi.fn<(expertId: string) => Promise<object>>();
const EXPERT_ID = 'a2c118f3-681f-4c52-bd06-ea8123068e1c';

function renderWithIntl(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return renderIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const NOTHING: ExpertLookupResponse = {
  available: true,
  lookup: null,
  state: 'idle',
  failureCode: null,
  canRequest: true,
  remainingToday: 17,
};

const FOUND: ExpertLookupResponse = {
  ...NOTHING,
  canRequest: false,
  lookup: {
    positions: [
      {
        title: 'Resident Engineer',
        employer: 'Consult JV',
        location: 'Hincesti, Moldova',
        startDate: '2025-09',
        description: 'Project: Rehabilitation of the R34 road.',
      },
    ],
    project: {
      name: 'Rehabilitation of the R34 road',
      country: 'Moldova',
      funder: 'EBRD',
      summary: 'Road rehabilitation, supervised for the Engineer.',
      endDate: '2027-12',
      endDateSource: {
        url: 'https://consult.example/r34',
        title: 'Supervision of R34',
        quote: 'Works are to be completed by December 2027',
        kind: 'consultant',
        published: '2026-06-26',
      },
      otherEndDate: null,
    },
    workEmail: {
      address: 't.expert@consult.example',
      status: 'verified',
      provider: 'provider-a',
      confirmedBy: 'provider-c',
      atEmployer: true,
    },
    personalEmail: {
      address: 'old@mail.example',
      status: 'invalid',
      provider: 'provider-b',
      confirmedBy: null,
      atEmployer: null,
    },
    checkedAt: '2026-11-27T09:00:00.000Z',
  },
};

describe('the lookup of an expert`s present work and contacts', () => {
  beforeEach(() => {
    requestLookup.mockReset();
    apiStub.client = { experts: { requestLookup } };
  });

  it('says what a lookup does and what is left today, and asks for one on a click', async () => {
    requestLookup.mockResolvedValue({ status: 'queued', remainingToday: 17 });
    renderWithIntl(<ExpertLookupPanel expertId={EXPERT_ID} lookup={NOTHING} />);
    expect(screen.getByText(/Lookups left for your organization today: 17/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Find current work and contacts' }));
    await waitFor(() => {
      expect(requestLookup).toHaveBeenCalledWith(EXPERT_ID);
    });
  });

  it('shows the position, the project with the page its end date was read on, and both addresses', () => {
    renderWithIntl(<ExpertLookupPanel expertId={EXPERT_ID} lookup={FOUND} />);
    expect(screen.getByText('Resident Engineer · Consult JV')).toBeTruthy();
    expect(screen.getByText('since September 2025 · Hincesti, Moldova')).toBeTruthy();
    expect(screen.getByText('Rehabilitation of the R34 road · Moldova')).toBeTruthy();
    expect(screen.getByText('Financed by EBRD')).toBeTruthy();
    expect(screen.getByText('Expected to end: December 2027')).toBeTruthy();
    expect(screen.getByText('“Works are to be completed by December 2027”')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Supervision of R34/u }).getAttribute('href')).toBe(
      'https://consult.example/r34',
    );
    // A checked address can be written to; one that takes no mail is shown, not linked.
    expect(
      screen.getByRole('link', { name: 't.expert@consult.example' }).getAttribute('href'),
    ).toBe('mailto:t.expert@consult.example');
    expect(screen.queryByRole('link', { name: 'old@mail.example' })).toBeNull();
    expect(screen.getByText('Does not accept mail')).toBeTruthy();
    // What is known of the work address short of the expert's word, and of the date's page.
    expect(screen.getByText('Two providers agree')).toBeTruthy();
    expect(screen.getByText('On the employer’s domain')).toBeTruthy();
    expect(screen.getByText('Employer’s own page · published 26 June 2026')).toBeTruthy();
    expect(screen.queryByText('Sources disagree about the end date.')).toBeNull();
    expect(screen.getByText(/The expert did not provide or confirm it/u)).toBeTruthy();
    // What was found is recent: no second lookup is offered.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a different end another page states, and an address that is not the employer`s', () => {
    const base = FOUND.lookup;
    if (!base?.project || !base.workEmail) {
      throw new Error('the fixture holds a dated project and a work address');
    }
    const disputed: ExpertLookupResponse = {
      ...FOUND,
      lookup: {
        ...base,
        workEmail: { ...base.workEmail, confirmedBy: null, atEmployer: false },
        project: {
          ...base.project,
          otherEndDate: {
            endDate: '2028-08',
            source: {
              url: 'https://news.example/r34',
              title: 'Minister asks for faster works',
              quote: 'completion is planned for August 2028',
              kind: 'media',
              published: null,
            },
          },
        },
      },
    };
    renderWithIntl(<ExpertLookupPanel expertId={EXPERT_ID} lookup={disputed} />);
    expect(screen.getByText('Sources disagree about the end date.')).toBeTruthy();
    expect(screen.getByText('Another source says: August 2028')).toBeTruthy();
    expect(screen.getByText('Media report')).toBeTruthy();
    expect(screen.getByText('Not the present employer’s domain')).toBeTruthy();
    expect(screen.queryByText('Two providers agree')).toBeNull();
  });

  it('says so when no address or end date was found', () => {
    const thin: ExpertLookupResponse = {
      ...FOUND,
      lookup:
        FOUND.lookup === null
          ? null
          : {
              ...FOUND.lookup,
              positions: [],
              project:
                FOUND.lookup.project === null
                  ? null
                  : { ...FOUND.lookup.project, endDate: null, endDateSource: null },
              workEmail: null,
              personalEmail: null,
            },
    };
    renderWithIntl(<ExpertLookupPanel expertId={EXPERT_ID} lookup={thin} />);
    expect(screen.getByText('The public profile names no current position.')).toBeTruthy();
    expect(screen.getByText('No end date was found.')).toBeTruthy();
    expect(screen.getAllByText('Not found')).toHaveLength(2);
  });

  it('shows a lookup under way, and why the last one failed', () => {
    const { unmount } = renderWithIntl(
      <ExpertLookupPanel
        expertId={EXPERT_ID}
        lookup={{ ...NOTHING, state: 'running', canRequest: false }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Looking up…' })).toHaveProperty('disabled', true);
    unmount();
    renderWithIntl(
      <ExpertLookupPanel
        expertId={EXPERT_ID}
        lookup={{ ...NOTHING, state: 'failed', failureCode: 'service_unavailable' }}
      />,
    );
    expect(screen.getByText('The lookup could not be completed. Try again later.')).toBeTruthy();
  });

  it('tells a member whose click queued nothing why', async () => {
    requestLookup.mockResolvedValue({ status: 'limit_reached', remainingToday: 0 });
    renderWithIntl(<ExpertLookupPanel expertId={EXPERT_ID} lookup={NOTHING} />);
    fireEvent.click(screen.getByRole('button', { name: 'Find current work and contacts' }));
    expect(await screen.findByText(/has used today’s lookups/u)).toBeTruthy();
  });

  it('offers an old lookup to be made again, and nothing where there is no provider', () => {
    const { unmount } = renderWithIntl(
      <ExpertLookupPanel expertId={EXPERT_ID} lookup={{ ...FOUND, canRequest: true }} />,
    );
    expect(screen.getByRole('button', { name: 'Look up again' })).toHaveProperty('disabled', false);
    unmount();
    const { container } = renderWithIntl(
      <ExpertLookupPanel
        expertId={EXPERT_ID}
        lookup={{ ...NOTHING, available: false, canRequest: false }}
      />,
    );
    expect(container.innerHTML).toBe('');
  });
});

describe('partialDate', () => {
  it('says a date as exactly as it was found', () => {
    expect(partialDate('2027', 'en')).toBe('2027');
    expect(partialDate('2027-12', 'en')).toBe('December 2027');
    expect(partialDate('2027-12', 'uz')).toBe('2027-yil dekabr');
    expect(partialDate('2027-12-31', 'en')).toBe('31 December 2027');
    expect(partialDate('soon', 'en')).toBe('soon');
  });
});
