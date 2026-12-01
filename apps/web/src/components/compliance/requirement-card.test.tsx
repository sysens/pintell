import type { AssessedRequirement } from '@pintell/contracts';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { RequirementCard } from './requirement-card';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const REQUIREMENT: AssessedRequirement = {
  id: 'req-1',
  key: 'annual_turnover_avg',
  labels: { uz: 'Oʻrtacha yillik aylanma', en: 'Average annual turnover', ru: 'Средний оборот' },
  description: 'Average annual turnover of at least USD 1,000,000.',
  expression: {
    kind: 'scalar',
    key: 'annual_turnover_avg',
    op: '>=',
    value: { amount: 1_000_000, currency: 'usd' },
  },
  importance: 'high',
  isMandatory: true,
  appliesTo: 'single',
  layer: 'L1',
  grounding: 'verified',
  evidenceQuote: 'The bidder shall have an average annual turnover of USD 1,000,000.',
  sourceDocumentId: null,
  section: 'notice',
  confidence: 0.92,
  reviewStatus: 'approved',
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
  trace: {
    label: 'Average annual turnover',
    verdict: 'failed',
    detail: 'USD 800,000 is below USD 1,000,000',
    unknownReason: null,
    children: [],
  },
};

/** The same criterion, open: the profile holds no turnover. */
const OPEN: AssessedRequirement = {
  ...REQUIREMENT,
  verdict: 'unknown',
  engineVerdict: 'unknown',
  unknownReason: 'missing_value',
};

function renderCard(
  answer: 'yes' | 'no' | null = null,
  requirement: AssessedRequirement = OPEN,
  onAnswer = vi.fn(),
) {
  return renderWithIntl(
    <RequirementCard
      requirement={requirement}
      answer={answer}
      saving={false}
      active={false}
      onShow={vi.fn()}
      onAnswer={onAnswer}
    />,
  );
}

describe('RequirementCard', () => {
  it('states the verdict in words with its own icon, not by colour alone', () => {
    renderCard(null, REQUIREMENT);
    const verdict = screen.getByText('Not met').closest('[data-slot=badge]');
    expect(verdict?.querySelector('svg')).not.toBeNull();
  });

  it('says what a second reading of a scan found, and nothing for any other source', () => {
    const plain = renderCard(null, REQUIREMENT);
    expect(screen.queryByText(/From a scan/u)).toBeNull();
    plain.unmount();
    const differs = renderCard(null, { ...REQUIREMENT, scanCheck: 'differs' });
    expect(screen.getByText(/gives different words here/u)).toBeTruthy();
    differs.unmount();
    renderCard(null, { ...REQUIREMENT, scanCheck: 'confirmed' });
    // Not "of the page": a quote that runs over a page break was checked against two pages.
    expect(screen.getByText('From a scan: a second reading gives the same text.')).toBeTruthy();
  });

  it('shows the verbatim quote and the engine working on request', () => {
    renderCard(null, REQUIREMENT);
    expect(screen.getByText(REQUIREMENT.evidenceQuote)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'How the verdict was reached' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show working' }));
    expect(screen.getByRole('list', { name: 'How the verdict was reached' })).toBeTruthy();
  });

  it('marks a chosen answer with an icon as well as a colour', () => {
    renderCard('no');
    const no = screen.getByRole('radio', { name: 'We do not' });
    expect(no.getAttribute('aria-checked')).toBe('true');
    expect(no.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('radio', { name: 'We meet it' }).querySelector('svg')).toBeNull();
  });

  it('offers no yes/no where the profile already decides', () => {
    renderCard(null, REQUIREMENT);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByText('Settled from your profile; no answer is needed.')).toBeTruthy();
  });

  it('flags an answer that contradicts the profile and lets it be withdrawn', () => {
    const onAnswer = vi.fn();
    renderCard('yes', { ...REQUIREMENT, declaration: 'yes', conflict: true }, onAnswer);
    expect(screen.getByRole('alert').textContent).toContain('contradicts your profile');
    expect(screen.getByText('Conflicts with profile')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw answer' }));
    expect(onAnswer).toHaveBeenCalledWith('req-1', null);
  });

  it('shows a criterion that does not apply without a verdict or a switch', () => {
    renderCard(null, {
      ...OPEN,
      standing: 'not_applicable',
      notApplicableReason: 'firm_only',
    });
    expect(screen.getByText('Does not apply to you')).toBeTruthy();
    expect(screen.queryByText('Not established yet')).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
