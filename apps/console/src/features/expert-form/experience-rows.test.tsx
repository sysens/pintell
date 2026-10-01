import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { emptyDraft, newExperience, type ExperienceDraft } from './draft';
import { ExperienceRows } from './experience-rows';
import { fakeExpertFormApi, renderWithApi } from './testing';
import { checkDraft, visibleProblems } from './validate';

const DATE_ORDER = 'The end date is before the start date.';

function experience(startDate: string, endDate: string): ExperienceDraft {
  return { ...newExperience(), company: { id: 'acme', name: 'Acme' }, startDate, endDate };
}

/** The rows as the form renders them before any save attempt. */
function renderRows(rows: ExperienceDraft[]) {
  const check = checkDraft({ ...emptyDraft('cat-1'), fullName: 'Ann Lee', experiences: rows });
  renderWithApi(
    <ExperienceRows rows={rows} onChange={vi.fn()} problems={visibleProblems(check, false)} />,
    fakeExpertFormApi({}),
  );
  return screen.getAllByRole('group');
}

describe('ExperienceRows dates', () => {
  it('shows the date order mistake on the row whose end is before its start', () => {
    const [backwards, same, ongoing] = renderRows([
      experience('2021-03-01', '2020-12-31'),
      experience('2020-05-01', '2020-05-01'),
      experience('2022-01-01', ''),
    ]);
    if (backwards === undefined || same === undefined || ongoing === undefined) {
      throw new Error('Expected three experience rows.');
    }

    expect(backwards.getAttribute('aria-label')).toBe('Experience 1');
    expect(within(backwards).getByText(DATE_ORDER)).toBeTruthy();
    const end = within(backwards).getByLabelText('End date');
    expect(end.getAttribute('aria-invalid')).toBe('true');
    expect(end.getAttribute('aria-describedby')).toContain(
      within(backwards).getByText(DATE_ORDER).id,
    );

    // Equal dates and an open end are fine.
    expect(within(same).queryByText(DATE_ORDER)).toBeNull();
    expect(within(ongoing).queryByText(DATE_ORDER)).toBeNull();
    expect(within(ongoing).getByLabelText('End date').getAttribute('aria-invalid')).toBeNull();
  });
});
