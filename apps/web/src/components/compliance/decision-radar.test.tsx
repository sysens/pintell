import type { DecisionCard as Decision, DecisionRadar } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SAMPLE_FACTS } from '@/testing/radar-fixtures';
import { renderWithIntl } from '@/testing/render';

import { DecisionCard } from './decision-card';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const RADAR_HREF = '/tenders/OP00463901/design-and-supervision#radar';

/** Every gate and minimum met: what the radar adds is all that is left to say. */
const MET: Decision = {
  gates: [],
  gateCriteria: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
  minimum: { satisfied: 1, failed: 0, unknown: 0, total: 1 },
  graded: { satisfied: 0, failed: 0, unknown: 0, total: 0 },
  recommendation: 'submit',
  gaps: [],
  needsEvidence: [],
  needsClarification: [],
  tenderRules: null,
};

const HIGH: DecisionRadar = {
  state: 'ready',
  computedAt: '2026-11-30T23:01:29.000Z',
  signals: [
    {
      code: 'submission_period',
      scope: 'notice',
      severity: 'high',
      finding: {
        kind: 'submission_period_short',
        severity: 'high',
        confidence: 'verified',
        facts: SAMPLE_FACTS.submission_period_short,
      },
      findings: 1,
    },
    {
      code: 'webmail_contact',
      scope: 'notice',
      severity: 'medium',
      finding: {
        kind: 'webmail_contact',
        severity: 'medium',
        confidence: 'verified',
        facts: SAMPLE_FACTS.webmail_contact,
      },
      findings: 1,
    },
  ],
  minorSignals: 2,
  notChecked: 1,
  holdsSubmit: true,
};

function renderCard(decision: Decision) {
  renderWithIntl(<DecisionCard decision={decision} groups={[]} radarHref={RADAR_HREF} />);
  return screen.getByRole('region', { name: /Questions for the buyer/ });
}

describe('the decision card’s radar section', () => {
  it('asks the buyer about each high and medium signal, and says the radar is why it holds', () => {
    const section = renderCard({ ...MET, recommendation: 'clarify', radar: HIGH });
    expect(screen.getByText('Ask the client before you submit')).toBeTruthy();
    expect(screen.getByText(/the risk radar raised questions about this procurement/)).toBeTruthy();
    expect(screen.queryByText(/depends on the tender’s wording/)).toBeNull();
    expect(within(section).getByText(/not a finding of wrongdoing/)).toBeTruthy();
    const items = within(section)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain(
      'Why is the submission period shorter than the Bank’s minimum, and will the buyer extend it?',
    );
    expect(items[0]).toContain('High');
    expect(items[0]).toContain('4 business days against a minimum of 10');
    expect(items[1]).toContain('is a free webmail address, not the agency’s own domain.');
    expect(
      within(section).getByText('2 lower-level signals are in the “Risk signals” block.'),
    ).toBeTruthy();
    expect(within(section).getByText(/1 check could not run for missing data/)).toBeTruthy();
    const link = within(section).getByRole('link', { name: /Evidence and sources/ });
    expect(link.getAttribute('href')).toBe(RADAR_HREF);
  });

  it('says the radar ran and raised nothing serious, and leaves the advice alone', () => {
    const quiet: DecisionRadar = {
      ...HIGH,
      signals: [],
      minorSignals: 0,
      notChecked: 0,
      holdsSubmit: false,
    };
    const section = renderCard({ ...MET, radar: quiet });
    expect(screen.getByText('Submit an EOI')).toBeTruthy();
    expect(
      within(section).getByText(/checked this tender and raised nothing high or medium/),
    ).toBeTruthy();
    expect(within(section).queryByRole('listitem')).toBeNull();
  });

  it('says the buyer and project checks are missing while the project radar is pending', () => {
    const quiet: DecisionRadar = { ...HIGH, signals: [], projectPending: true, holdsSubmit: false };
    const section = renderCard({ ...MET, radar: quiet });
    expect(within(section).getByText(/raised nothing high or medium/)).toBeTruthy();
    expect(
      within(section).getByText(/project’s health are not checked under the current rules yet/),
    ).toBeTruthy();
  });

  it('says a pending radar has not checked the tender, never that it is clean', () => {
    const section = renderCard({ ...MET, radar: { state: 'pending' } });
    expect(
      within(section).getByText(/has not checked this tender under its current rules yet/),
    ).toBeTruthy();
    expect(within(section).queryByText(/raised nothing/)).toBeNull();
    expect(within(section).queryByRole('link')).toBeNull();
  });

  it('names an uncovered bank and an unread radar for what they are', () => {
    const { unmount } = renderWithIntl(
      <DecisionCard
        decision={{ ...MET, radar: { state: 'unsupported' } }}
        groups={[]}
        radarHref={RADAR_HREF}
      />,
    );
    expect(screen.getByText(/covers World Bank tenders only/)).toBeTruthy();
    unmount();
    const section = renderCard({ ...MET, radar: null });
    expect(within(section).getByText(/could not be read just now/)).toBeTruthy();
    expect(within(section).queryByText(/raised nothing/)).toBeNull();
  });
});
