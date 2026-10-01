import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ListCard, ListCardFact, ListCardHeader } from './list-card.js';

describe('ListCard', () => {
  it('renders the title at the requested level and its facts as a description list', () => {
    render(
      <ListCard
        headingLevel={2}
        title={<a href="/tenders/1">Rural roads</a>}
        eyebrow="World Bank"
        details={
          <>
            <ListCardFact label="Country">Uzbekistan</ListCardFact>
            <ListCardFact label="Sector" showLabel>
              Works
            </ListCardFact>
          </>
        }
        status={<span>Open</span>}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Rural roads' })).toBeTruthy();
    const terms = screen.getAllByRole('term');
    expect(terms.map((term) => term.textContent)).toEqual(['Country', 'Sector']);
    expect(terms[0]?.className).toContain('sr-only');
    expect(terms[1]?.className).not.toContain('sr-only');
    expect(screen.getAllByRole('definition').map((value) => value.textContent)).toEqual([
      'Uzbekistan',
      'Works',
    ]);
  });

  it('marks the variant so a framed list can draw its own dividers', () => {
    const { container } = render(<ListCard variant="row" title="Row" />);
    expect(container.querySelector('[data-slot=list-card]')?.getAttribute('data-variant')).toBe(
      'row',
    );
  });

  it('keeps the column captions away from assistive technology', () => {
    const { container } = render(
      <ListCardHeader identity="Tender" details="Details" status="Stage" />,
    );
    expect(
      container.querySelector('[data-slot=list-card-header]')?.getAttribute('aria-hidden'),
    ).toBe('true');
  });
});
