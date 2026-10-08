import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { adbTender } from '@/testing/opportunity-fixtures';
import { renderWithIntl } from '@/testing/render';

import { DetailHeader } from './detail-header';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const MANUAL_BADGE = 'Added by a Pintell expert';
const UNDP = 'United Nations Development Programme';

/** A notice an operator entered by hand for a funder Pintell does not sync, with no published page. */
const manual = adbTender({
  source: 'other',
  funderName: UNDP,
  provenance: 'manual',
  sourceUrl: null,
});

describe('DetailHeader', () => {
  it('names the bank and links its page for a notice read from the feed', () => {
    const tender = adbTender();
    renderWithIntl(<DetailHeader tender={tender} viewer="member" />);
    expect(screen.getByText('Asian Development Bank')).toBeTruthy();
    expect(screen.queryByText(MANUAL_BADGE)).toBeNull();
    const source = screen.getByRole('link', { name: /selfservice\.adb\.org/u });
    expect(source.getAttribute('href')).toBe(tender.sourceUrl);
  });

  it("joins the bank's two pages in one group, with the eligibility check apart", () => {
    renderWithIntl(<DetailHeader tender={adbTender()} viewer="member" />);
    const group = screen.getByRole('group', { name: /The bank’s own pages for this tender/u });
    expect(within(group).getAllByRole('link')).toHaveLength(2);
    expect(within(group).getByRole('link', { name: /Bank notices/u })).toBeTruthy();
    const check = screen.getByRole('link', { name: /Check eligibility/u });
    expect(group.contains(check)).toBe(false);
  });

  it('has no share, print or copy-reference buttons', () => {
    renderWithIntl(<DetailHeader tender={adbTender()} viewer="member" />);
    expect(screen.queryByRole('button', { name: /Share|Print|Copy/u })).toBeNull();
  });

  it('marks a notice a Pintell expert entered, and says what that means', () => {
    renderWithIntl(<DetailHeader tender={manual} viewer="member" />);
    const badge = screen.getByText(MANUAL_BADGE);
    expect(badge.getAttribute('title')).toBe(
      'Entered by Pintell’s specialists, who add tenders our bank feeds have not picked up.',
    );
  });

  it('names a funder Pintell does not sync by the name the operator gave', () => {
    renderWithIntl(<DetailHeader tender={manual} viewer="member" />);
    expect(screen.getByText(UNDP)).toBeTruthy();
    expect(screen.getByText('UNDP').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByText('Other funder')).toBeNull();
  });

  it('offers no source link when the notice has no published page', () => {
    renderWithIntl(<DetailHeader tender={manual} viewer="member" />);
    expect(screen.queryByRole('link', { name: /Open on|Open the source page/u })).toBeNull();
  });
});
