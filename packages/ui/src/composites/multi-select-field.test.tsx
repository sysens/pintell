import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  MultiSelectField,
  type MultiSelectGroup,
  type MultiSelectMatchMode,
} from './multi-select-field.js';

const GROUPS: MultiSelectGroup[] = [
  { heading: 'Regions', options: [{ value: 'region:cis', label: 'CIS and Afghanistan' }] },
  {
    heading: 'Countries',
    options: [
      { value: 'Uzbekistan', label: 'Oʻzbekiston', count: 1204 },
      { value: 'Kazakhstan', label: 'Qozogʻiston', count: 80 },
      { value: 'Tajikistan', label: 'Tojikiston', count: 12 },
    ],
  },
];

const labels = { search: 'Search…', empty: 'Nothing matches', clear: 'Clear selection' };
const matchLabels = {
  any: 'Any',
  all: 'All',
  anyHint: 'shows results that contain at least one of the selected items',
  allHint: 'shows only results that contain every selected item',
};

beforeAll(() => {
  // jsdom has no layout: cmdk and Radix measure the list and scroll the active option into view.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
});

function Harness({
  initial = [],
  onChange = vi.fn(),
  onSearchChange,
}: {
  initial?: string[];
  onChange?: (next: string[]) => void;
  onSearchChange?: (search: string) => void;
}) {
  const [selected, setSelected] = useState(initial);
  const [mode, setMode] = useState<MultiSelectMatchMode>('any');
  return (
    <MultiSelectField
      label="Locations"
      placeholder="Any"
      groups={GROUPS}
      selected={selected}
      onSelectedChange={(next) => {
        setSelected(next);
        onChange(next);
      }}
      labels={labels}
      match={{ value: mode, onValueChange: setMode, labels: matchLabels }}
      formatCount={(count) => count.toLocaleString('en')}
      onSearchChange={onSearchChange}
    />
  );
}

function trigger(): HTMLElement {
  return screen.getByRole('button', { name: /Locations/ });
}

function option(name: RegExp): HTMLElement {
  return screen.getByRole('option', { name });
}

describe('MultiSelectField', () => {
  it('reads like an input: the label, then the placeholder or the selection', () => {
    render(<Harness initial={['Kazakhstan', 'Uzbekistan']} />);
    expect(trigger().textContent).toContain('Qozogʻiston, Oʻzbekiston');
    expect(trigger().textContent).toContain('2');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens a grouped checklist with counts and reports the selection in list order', () => {
    const onChange = vi.fn();
    render(<Harness initial={['Tajikistan']} onChange={onChange} />);
    fireEvent.click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Regions')).toBeTruthy();
    expect(screen.getByText('1,204')).toBeTruthy();
    expect(option(/Tojikiston/).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(option(/Oʻzbekiston/));
    expect(onChange).toHaveBeenLastCalledWith(['Uzbekistan', 'Tajikistan']);
    expect(option(/Oʻzbekiston/).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(option(/Tojikiston/));
    expect(onChange).toHaveBeenLastCalledWith(['Uzbekistan']);
  });

  it('narrows the options to labels containing the search text', () => {
    render(<Harness />);
    fireEvent.click(trigger());
    fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'qozo' } });
    expect(option(/Qozogʻiston/)).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Tojikiston/ })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'atlantis' } });
    expect(screen.getByText('Nothing matches')).toBeTruthy();
  });

  it('toggles the highlighted option with Enter', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(trigger());
    const search = screen.getByPlaceholderText('Search…');
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith(['Uzbekistan']);
  });

  it('switches between ANY and ALL and explains the current mode', () => {
    render(<Harness />);
    fireEvent.click(trigger());
    expect(screen.getByText(/at least one of the selected items/)).toBeTruthy();
    const matchAll = screen.getByRole('switch', { name: 'All' });
    fireEvent.click(matchAll);
    expect(matchAll.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/every selected item/)).toBeTruthy();
  });

  it('leaves searching to the caller when it searches on the server', () => {
    const onSearchChange = vi.fn();
    render(<Harness onSearchChange={onSearchChange} />);
    fireEvent.click(trigger());
    fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'atlantis' } });
    expect(onSearchChange).toHaveBeenLastCalledWith('atlantis');
    expect(option(/Tojikiston/)).toBeTruthy();
  });

  it('clears the whole selection', () => {
    const onChange = vi.fn();
    render(<Harness initial={['Uzbekistan']} onChange={onChange} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(trigger().textContent).toContain('Any');
  });
});
