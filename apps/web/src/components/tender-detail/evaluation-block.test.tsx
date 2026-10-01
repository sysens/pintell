import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { evaluationView, type EvaluationView } from '@/lib/tenders/evaluation-view';
import { ADB_OPPORTUNITY } from '@/testing/opportunity-fixtures';
import { renderWithIntl } from '@/testing/render';

import { EvaluationBlock } from './evaluation-block';

function adbView(): EvaluationView {
  const view = evaluationView(ADB_OPPORTUNITY.evaluation, []);
  if (view === null) {
    throw new Error('expected the ADB evaluation');
  }
  return view;
}

describe('EvaluationBlock', () => {
  it('ends the table with the total points and weight, in the table and on phones', () => {
    const { container } = renderWithIntl(<EvaluationBlock view={adbView()} viewer="member" />);
    const totals = container.querySelectorAll('[data-row="total"]');
    expect(totals).toHaveLength(2);
    for (const total of totals) {
      expect(total.textContent).toContain('Total');
      expect(total.textContent).toContain('1,000 pts');
      expect(total.textContent).toContain('100%');
    }
  });

  it('states the pass mark out of the total', () => {
    renderWithIntl(<EvaluationBlock view={adbView()} viewer="member" />);
    expect(
      screen.getByText('A proposal needs at least 750 of 1,000 technical points to be considered.'),
    ).toBeTruthy();
  });

  it('marks the lines as the bank’s own and hides columns no line fills', () => {
    renderWithIntl(<EvaluationBlock view={adbView()} viewer="member" />);
    expect(screen.getByText('From the bank’s form')).toBeTruthy();
    const table = screen.getAllByRole('table')[0];
    if (table === undefined) {
      throw new Error('expected the evaluation table');
    }
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['Part', 'Criterion', 'Max. points', 'Weight']);
  });

  it('lists how each expert’s CV is weighted by origin', () => {
    renderWithIntl(<EvaluationBlock view={adbView()} viewer="member" />);
    const weights = screen.getByRole('heading', { name: 'How each expert’s CV is weighted' });
    const section = weights.closest('section');
    if (section === null) {
      throw new Error('expected the weights section');
    }
    expect(within(section).getByText('International')).toBeTruthy();
    expect(within(section).getByText('General qualifications')).toBeTruthy();
    // International CVs are not scored on organization experience.
    expect(within(section).getByText('—')).toBeTruthy();
  });

  it('marks each line with who stated it when form and extracted lines are mixed', () => {
    const view = adbView();
    const [first, ...rest] = view.rows;
    if (first === undefined) {
      throw new Error('expected rows');
    }
    const mixed: EvaluationView = {
      ...view,
      rows: [{ ...first, origin: 'extracted' }, ...rest],
      origins: ['extracted', 'source_form'],
    };
    renderWithIntl(<EvaluationBlock view={mixed} viewer="member" />);
    expect(screen.getAllByText('Read by AI').length).toBeGreaterThan(0);
  });

  it('is not shown to a visitor', () => {
    const { container } = renderWithIntl(<EvaluationBlock view={adbView()} viewer="visitor" />);
    expect(container.textContent).toBe('');
  });
});
