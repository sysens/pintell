import { tenderPreviewSchema } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { adbTender } from '@/testing/opportunity-fixtures';
import { renderWithIntl } from '@/testing/render';

import { KeyFacts } from './key-facts';

function terms(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('dt')].map((term) => term.textContent);
}

describe('KeyFacts', () => {
  it('leads with the money and the deadline, in the bank’s time zone', () => {
    const { container } = renderWithIntl(<KeyFacts tender={adbTender()} viewer="member" />);
    expect(terms(container).slice(0, 2)).toEqual(['Budget', 'Deadline']);
    expect(screen.getByText('USD 320,420, ceiling')).toBeTruthy();
    expect(screen.getByText('Manila time')).toBeTruthy();
    expect(screen.getByText('12 months')).toBeTruthy();
    expect(screen.getByText('Lump sum')).toBeTruthy();
  });

  it('leaves out a fact the bank does not publish instead of showing a dash', () => {
    const tender = adbTender({ budget: null, projectAmount: null, opportunity: null });
    const { container } = renderWithIntl(<KeyFacts tender={tender} viewer="member" />);
    expect(terms(container)).not.toContain('Budget');
    expect(terms(container)).not.toContain('Project cost');
    expect(terms(container)).not.toContain('Duration');
    expect(container.textContent).not.toContain('—');
  });

  it('shows a visitor the public facts only', () => {
    const preview = tenderPreviewSchema.parse({ ...adbTender(), access: 'preview' });
    const { container } = renderWithIntl(<KeyFacts tender={preview} viewer="visitor" />);
    expect(terms(container)).toContain('Budget');
    expect(terms(container)).not.toContain('Contract type');
  });
});
