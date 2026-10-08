import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { EmailAction } from './email-action';

const TITLE = 'Rural Development Capacity Support';

describe('EmailAction', () => {
  it('offers submission by e-mail with the address selectable and copyable', () => {
    renderWithIntl(<EmailAction email="piu@mded.gov.md" title={TITLE} />);
    const link = screen.getByRole('link', { name: /Submit by e-mail/ });
    expect(link.getAttribute('href')).toBe(
      `mailto:piu@mded.gov.md?subject=${encodeURIComponent(`Proposal: ${TITLE}`)}`,
    );
    expect(screen.getByText('piu@mded.gov.md').className).toContain('select-all');
    expect(screen.getByRole('button', { name: 'Copy the address' })).toBeTruthy();
  });
});
