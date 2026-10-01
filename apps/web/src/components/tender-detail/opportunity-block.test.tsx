import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { OpportunityBlock } from './opportunity-block';

describe('OpportunityBlock', () => {
  it('renders a member block under its stable id and heading', () => {
    const { container } = renderWithIntl(
      <OpportunityBlock id="cost-estimate" viewer="member" title="Cost estimate">
        <p>Remuneration</p>
      </OpportunityBlock>,
    );
    const section = container.querySelector('section#cost-estimate');
    expect(section?.getAttribute('data-block')).toBe('cost-estimate');
    expect(screen.getByRole('heading', { name: 'Cost estimate' })).toBeTruthy();
  });

  it('renders nothing of a member block to a visitor', () => {
    const { container } = renderWithIntl(
      <OpportunityBlock id="cost-estimate" viewer="visitor" title="Cost estimate">
        <p>Remuneration</p>
      </OpportunityBlock>,
    );
    expect(container.innerHTML).toBe('');
  });

  it('gives a visitor the teaser in place of the content, and nothing without one', () => {
    renderWithIntl(
      <OpportunityBlock id="scope" viewer="visitor" title="Scope" teaser={<p>Opening</p>}>
        <p>Full scope</p>
      </OpportunityBlock>,
    );
    expect(screen.getByText('Opening')).toBeTruthy();
    expect(screen.queryByText('Full scope')).toBeNull();
    const { container } = renderWithIntl(
      <OpportunityBlock id="scope" viewer="visitor" title="Scope">
        <p>Full scope</p>
      </OpportunityBlock>,
    );
    expect(container.innerHTML).toBe('');
  });
});
