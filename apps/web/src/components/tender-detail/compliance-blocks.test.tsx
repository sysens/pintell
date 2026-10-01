import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { complianceParts } from '@/lib/tenders/opportunity-view';
import { requirementRow, requirementsOf } from '@/testing/opportunity-fixtures';
import { renderWithIntl } from '@/testing/render';

import { ComplianceBlocks } from './compliance-blocks';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

function renderBlocks(
  torSource: 'document' | 'form' | null,
  sections: ('notice' | 'tor')[],
) {
  const rows = sections.map((section, index) =>
    requirementRow(`r${String(index)}`, section, `${section} requirement ${String(index)}`),
  );
  const requirements = requirementsOf(rows, torSource);
  return renderWithIntl(
    <ComplianceBlocks
      parts={complianceParts(requirements, 'current')}
      requirements={requirements}
      tenderId="ADB-CSRN-122858"
      viewer="member"
    />,
  );
}

describe('ComplianceBlocks', () => {
  it('keeps what the notice asks for and what the ToR asks for in two separate blocks', () => {
    const { container } = renderBlocks('document', ['notice', 'tor']);
    const notice = container.querySelector('#compliance-notice');
    const tor = container.querySelector('#compliance-tor');
    if (!(notice instanceof HTMLElement) || !(tor instanceof HTMLElement)) {
      throw new Error('expected both compliance blocks');
    }
    expect(within(notice).getByText('notice requirement 0')).toBeTruthy();
    expect(within(notice).queryByText('tor requirement 1')).toBeNull();
    expect(within(tor).getByText('tor requirement 1')).toBeTruthy();
    expect(within(tor).queryByText('notice requirement 0')).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Compliance based on the Terms of Reference' }),
    ).toBeTruthy();
  });

  it('says in words that no ToR is held, and lists the notice requirements alone', () => {
    const { container } = renderBlocks(null, ['notice']);
    const tor = container.querySelector('#compliance-tor');
    if (!(tor instanceof HTMLElement)) {
      throw new Error('expected the ToR block');
    }
    expect(within(tor).getByText(/Compliance here covers only the EOI/)).toBeTruthy();
    expect(tor.querySelector('[data-no-tor]')).not.toBeNull();
    expect(within(tor).queryByRole('listitem')).toBeNull();
    expect(container.querySelector('#compliance-notice')).not.toBeNull();
  });

  it('says the ToR came from the bank form instead of warning that none is held', () => {
    const { container } = renderBlocks('form', ['notice']);
    const tor = container.querySelector('#compliance-tor');
    if (!(tor instanceof HTMLElement)) {
      throw new Error('expected the ToR block');
    }
    expect(tor.querySelector('[data-tor-form]')).not.toBeNull();
    expect(tor.querySelector('[data-no-tor]')).toBeNull();
    expect(within(tor).getByText(/Terms of Reference tab/)).toBeTruthy();
  });

  it('shows no ToR block when a ToR is held but asks for nothing', () => {
    const { container } = renderBlocks('document', ['notice']);
    expect(container.querySelector('#compliance-tor')).toBeNull();
  });

  it('keeps each requirement’s source quote behind a disclosure', () => {
    renderBlocks('document', ['notice']);
    expect(screen.getByText('Source text').closest('details')).not.toBeNull();
  });
});
