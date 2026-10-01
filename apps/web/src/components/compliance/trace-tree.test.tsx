import type { AssessmentTrace } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { TraceTree } from './trace-tree';

const TRACE: AssessmentTrace = {
  label: 'Average annual turnover',
  verdict: 'failed',
  detail: 'Average annual turnover: USD 800,000 is below USD 1,000,000',
  unknownReason: null,
  children: [
    {
      label: 'member 1',
      verdict: 'failed',
      detail: '',
      unknownReason: null,
      children: [],
    },
  ],
};

describe('TraceTree', () => {
  it('shows every step of the working with its verdict, falling back to the label', () => {
    renderWithIntl(<TraceTree trace={TRACE} />);
    const tree = screen.getByRole('list', { name: 'How the verdict was reached' });
    const steps = within(tree).getAllByRole('listitem');
    expect(steps).toHaveLength(2);
    expect(steps[0]?.textContent).toContain('is below USD 1,000,000');
    expect(steps[1]?.textContent).toBe('Not met: member 1');
  });
});
