import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FacetFilter, type FacetOption } from './facet-filter.js';

const OPTIONS: FacetOption[] = [
  { value: 'uz', label: 'Uzbekistan', count: 120 },
  { value: 'kz', label: 'Kazakhstan', count: 80 },
  { value: 'kg', label: 'Kyrgyz Republic', count: 40 },
  { value: 'tj', label: 'Tajikistan', count: 12 },
];

const labels = { showMore: 'Show more', showLess: 'Show less' };

function Harness({
  initial = [],
  onChange,
}: {
  initial?: string[];
  onChange?: (next: string[]) => void;
}) {
  const [selected, setSelected] = useState(initial);
  return (
    <FacetFilter
      title="Country"
      options={OPTIONS}
      selected={selected}
      onSelectedChange={(next) => {
        setSelected(next);
        onChange?.(next);
      }}
      labels={labels}
      limit={2}
    />
  );
}

function checkbox(name: RegExp): HTMLElement {
  return screen.getByRole('checkbox', { name });
}

describe('FacetFilter', () => {
  it('shows the first options with their counts and hides the rest behind "show more"', () => {
    render(<Harness />);
    expect(checkbox(/Uzbekistan/).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Tajikistan/ })).toBeNull();

    const more = screen.getByRole('button', { name: 'Show more' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(checkbox(/Tajikistan/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show less' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('adds and removes values, reporting them in option order', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.click(checkbox(/Kazakhstan/));
    expect(onChange).toHaveBeenLastCalledWith(['kz']);
    expect(checkbox(/Kazakhstan/).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(checkbox(/Uzbekistan/));
    expect(onChange).toHaveBeenLastCalledWith(['uz', 'kz']);

    fireEvent.click(checkbox(/Kazakhstan/));
    expect(onChange).toHaveBeenLastCalledWith(['uz']);
  });

  it('toggles an option by its label', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByText('Uzbekistan'));
    expect(onChange).toHaveBeenLastCalledWith(['uz']);
  });

  it('keeps a selected option visible even beyond the limit', () => {
    render(<Harness initial={['tj']} />);
    expect(checkbox(/Tajikistan/).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('checkbox', { name: /Kyrgyz/ })).toBeNull();
  });

  it('collapses the group from its heading', () => {
    render(<Harness />);
    const heading = screen.getByRole('button', { name: /Country/ });
    expect(heading.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(heading);
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('checkbox', { name: /Uzbekistan/ })).toBeNull();
  });
});
