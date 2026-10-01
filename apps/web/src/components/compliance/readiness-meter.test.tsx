import type { AssessmentScore } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { readinessView } from '@/lib/compliance/readiness';
import { renderWithIntl } from '@/testing/render';

import { ReadinessMeter } from './readiness-meter';

const SCORE: AssessmentScore = {
  score: 0.45,
  ceiling: 0.8,
  weights: { earned: 9, open: 7, lost: 4, total: 20 },
  byImportance: [
    { importance: 'high', earned: 6, total: 10, count: 3 },
    { importance: 'medium', earned: 3, total: 8, count: 4 },
    { importance: 'low', earned: 0, total: 2, count: 1 },
  ],
};

describe('readiness meter', () => {
  it('always shows two fractions — established and reachable — never a single percentage', () => {
    const { container } = renderWithIntl(
      <ReadinessMeter score={SCORE} status="incomplete" saving={false} />,
    );
    expect(container.textContent).toContain('Established: 45%');
    expect(container.textContent).toContain('Reachable: 80%');
    const meter = screen.getByRole('meter');
    expect(meter.getAttribute('aria-valuenow')).toBe('45');
    expect(meter.getAttribute('aria-valuetext')).toBe('45% established, 80% reachable');
  });

  it('labels the met, open and lost weight and says what closes the gap', () => {
    const { container } = renderWithIntl(
      <ReadinessMeter score={SCORE} status="incomplete" saving={false} />,
    );
    const text = container.textContent;
    expect(text).toContain('Met: 45%');
    expect(text).toContain('Still open: 35%');
    expect(text).toContain('Already lost: 20%');
    expect(text).toContain(
      'Answer the open requirements or complete your profile to close the gap.',
    );
    expect(text).toContain('60% (3 requirements)');
  });

  it('keeps the numbers when blocked and says why', () => {
    const { container } = renderWithIntl(<ReadinessMeter score={SCORE} status="blocked" saving />);
    expect(container.textContent).toContain('Established: 45%');
    expect(container.textContent).toContain('the bid is ruled out');
    expect(container.textContent).toContain('Updating…');
  });

  it('renders nothing for an unrated tender rather than a vacuous figure', () => {
    const empty: AssessmentScore = {
      ...SCORE,
      weights: { earned: 0, open: 0, lost: 0, total: 0 },
      byImportance: [],
    };
    const { container } = renderWithIntl(
      <ReadinessMeter score={empty} status="unrated" saving={false} />,
    );
    expect(container.textContent).toBe('');
    expect(readinessView(SCORE, 'unrated')).toBeNull();
  });

  it('calls a fully settled bid settled', () => {
    const settled = readinessView({ ...SCORE, score: 0.8, ceiling: 0.8 }, 'eligible');
    expect(settled?.note).toBe('settled');
  });
});
