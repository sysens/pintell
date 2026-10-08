import type {
  AssessedRequirement,
  Assessment,
  JvScenarioResult,
  JvSimulation,
  Partner,
  PartnerList,
} from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl } from '@/testing/render';
import { chooseOption } from '@/testing/select';

import { JvSimulationPanel } from './jv-simulation-panel';

const api = {
  list: vi.fn<() => Promise<PartnerList>>(),
  simulate: vi.fn<(tenderId: string, partnerId: string) => Promise<JvSimulation>>(),
};

vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const TENDER = 'AIIB-BWSP-WS-03';
const TITLE = 'Bukhara WSS PM & Supervision';

function partner(id: string, name: string): Partner {
  return {
    id,
    name,
    country: 'Germany',
    relationship: 'prospective',
    capability: { scalars: {}, collections: {} },
    updatedAt: '2026-10-01T09:00:00.000Z',
  };
}

const WATER = '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0c01';
const PARTNER = '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0c02';
const OTHER = '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0c03';

function requirement(id: string, en: string): AssessedRequirement {
  return {
    id,
    key: 'annual_turnover_avg',
    labels: { uz: en, en, ru: en },
    description: `${en}.`,
    expression: { kind: 'scalar', key: 'staff_total', op: '>=', value: 10 },
    importance: 'high',
    isMandatory: true,
    appliesTo: 'single',
    layer: 'L2',
    grounding: 'verified',
    evidenceQuote: `${en} as the notice states it.`,
    sourceDocumentId: null,
    section: 'notice',
    confidence: 0.9,
    reviewStatus: 'not_required',
    isPrivate: false,
    verdict: 'failed',
    engineVerdict: 'failed',
    decidedBy: 'engine',
    declaration: null,
    conflict: false,
    standing: 'counted',
    notApplicableReason: null,
    unknownReason: null,
    missing: [],
    trace: { label: en, verdict: 'failed', detail: '', unknownReason: null, children: [] },
  };
}

const TURNOVER = '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0d01';
const LEAD = '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0d02';
const GROUPS: Assessment['groups'] = [
  {
    group: 'financial',
    requirements: [requirement(TURNOVER, 'Annual turnover of USD 5 million in any year')],
  },
];

function scenario(
  name: JvScenarioResult['scenario'],
  satisfied: number,
  turnover: 'satisfied' | 'failed',
): JvScenarioResult {
  return {
    scenario: name,
    gateCriteria: { satisfied: 1, failed: 0, unknown: 0, total: 1 },
    minimum: { satisfied, failed: 4 - satisfied, unknown: 0, total: 4 },
    recommendation: satisfied === 4 ? 'submit' : 'consider_jv',
    verdicts: [
      { requirementId: TURNOVER, verdict: turnover },
      { requirementId: LEAD, verdict: name === 'alone' ? 'failed' : 'satisfied' },
      { requirementId: WATER, verdict: 'satisfied' },
    ],
  };
}

/** The Bukhara example of M3: alone 1/4, combined 4/4, each member 2/4; the rule unclear. */
const SIMULATION: JvSimulation = {
  partnerId: PARTNER,
  partnerName: 'Fiktiv Water Consult GmbH',
  scenarios: [
    scenario('each_member', 2, 'failed'),
    scenario('alone', 1, 'failed'),
    scenario('combined', 4, 'satisfied'),
  ],
  outcome: 'pending_clarification',
  applicable: null,
};

function renderPanel(reference: string | null = 'BWSP-WS/QCBS/03') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <JvSimulationPanel tenderId={TENDER} groups={GROUPS} title={TITLE} reference={reference} />
    </QueryClientProvider>,
  );
}

/** The drafted letter's text; empty when the panel drafted none. */
function letterText(): string {
  const letter = screen.queryByRole('textbox', { name: 'Clarification request' });
  return letter instanceof HTMLTextAreaElement ? letter.value : '';
}

async function run(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: 'Run the simulation' }));
  await screen.findByRole('list');
}

// The first render pays for a cold jsdom and the intl catalogue.
describe('JvSimulationPanel', { timeout: 60_000 }, () => {
  beforeEach(() => {
    api.list.mockReset();
    api.simulate.mockReset();
    api.list.mockResolvedValue({
      items: [partner(PARTNER, 'Fiktiv Water Consult GmbH'), partner(OTHER, 'Navoiy Roads LLC')],
    });
    apiStub.client = { organization: { partners: api } };
  });

  it('stays hidden while the organization has no partner', async () => {
    api.list.mockResolvedValue({ items: [] });
    const { container } = renderPanel();
    await waitFor(() => {
      expect(api.list).toHaveBeenCalled();
    });
    expect(container.textContent).toBe('');
  });

  it('reads the tender three ways with the chosen partner, side by side', async () => {
    api.simulate.mockResolvedValue({ ...SIMULATION, partnerId: OTHER });
    renderPanel();
    const select = await screen.findByRole('combobox', { name: 'Partner' });
    chooseOption(select, 'Navoiy Roads LLC');
    await run();
    expect(api.simulate).toHaveBeenCalledWith(TENDER, OTHER);
    const cards = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      'Your firm alone',
      'With the partner, combined',
      'With the partner, each member',
    ]);
    expect(within(cards[0] ?? document.body).getByText('1 of 4 met')).toBeTruthy();
    expect(within(cards[1] ?? document.body).getByText('4 of 4 met')).toBeTruthy();
    expect(within(cards[1] ?? document.body).getByText('Submit an EOI')).toBeTruthy();
    expect(within(cards[2] ?? document.body).getAllByText('1 of 1 met')).toHaveLength(1);
    expect(screen.queryByText('Applies')).toBeNull();
  });

  it('drafts the clarification on how a JV is measured, ready to copy', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    api.simulate.mockResolvedValue(SIMULATION);
    renderPanel();
    await run();
    expect(
      screen.getByText(/does not say whether the thresholds apply to each member/),
    ).toBeTruthy();
    const text = letterText();
    expect(text).toContain(`Request for clarification: ${TITLE}`);
    expect(text).toContain('Reference: BWSP-WS/QCBS/03');
    expect(text).toContain(
      'by each member of the joint venture separately, or by the members combined',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy the letter' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(text);
    });
  });

  it('lists the criteria a reading changes by their own labels', async () => {
    api.simulate.mockResolvedValue(SIMULATION);
    renderPanel(null);
    await run();
    fireEvent.click(screen.getByText('Criteria that change with the reading (2)'));
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(table).getByRole('rowheader', { name: /Annual turnover/ })).toBeTruthy();
    expect(within(table).getByText('A criterion not shown on this page')).toBeTruthy();
    expect(letterText()).toContain('Request for clarification');
    expect(letterText()).not.toContain('Reference:');
  });

  it('highlights the reading the tender states, and asks nothing', async () => {
    api.simulate.mockResolvedValue({
      ...SIMULATION,
      outcome: 'applies',
      applicable: 'each_member',
    });
    renderPanel();
    await run();
    const applies = screen.getByText('Applies').closest('li');
    expect(applies?.getAttribute('aria-current')).toBe('true');
    expect(within(applies ?? document.body).getByRole('heading').textContent).toBe(
      'With the partner, each member',
    );
    expect(screen.queryByRole('textbox', { name: 'Clarification request' })).toBeNull();
  });

  it('says plainly when the tender allows no joint venture', async () => {
    api.simulate.mockResolvedValue({ ...SIMULATION, outcome: 'not_allowed', applicable: 'alone' });
    renderPanel();
    await run();
    expect(screen.getByText(/does not allow joint ventures/)).toBeTruthy();
    expect(screen.getAllByText('Not allowed')).toHaveLength(2);
    const applies = screen.getByText('Applies').closest('li');
    expect(within(applies ?? document.body).getByRole('heading').textContent).toBe(
      'Your firm alone',
    );
  });
});
