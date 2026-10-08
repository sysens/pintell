import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { SelectField, type SelectFieldOption } from './select-field.js';

const COUNTRIES: SelectFieldOption[] = [
  { value: 'uz', label: 'Oʻzbekiston' },
  { value: 'kz', label: 'Qozogʻiston' },
];

beforeAll(() => {
  // jsdom has no layout: Radix measures its trigger and scrolls the chosen item into view.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

/** Opens the list from the trigger with the keyboard and picks an option. */
function choose(trigger: HTMLElement, name: string): void {
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
}

function Harness({
  initial = '',
  onChange = vi.fn(),
  keepUnlisted = false,
}: {
  initial?: string;
  onChange?: (value: string) => void;
  keepUnlisted?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <SelectField
      aria-label="Country"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      options={COUNTRIES}
      emptyLabel="Not chosen"
      keepUnlisted={keepUnlisted}
    />
  );
}

describe('SelectField', () => {
  it('shows the chosen option’s label, or the empty choice’s text before one is made', () => {
    const { unmount } = render(<Harness initial="kz" />);
    expect(screen.getByRole('combobox', { name: 'Country' }).textContent).toBe('Qozogʻiston');
    unmount();
    render(<Harness />);
    expect(screen.getByRole('combobox', { name: 'Country' }).textContent).toBe('Not chosen');
  });

  it('lists the empty choice first and reports it as an empty string', () => {
    const onChange = vi.fn();
    render(<Harness initial="uz" onChange={onChange} />);
    const trigger = screen.getByRole('combobox', { name: 'Country' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    const names = within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(names).toEqual(['Not chosen', 'Oʻzbekiston', 'Qozogʻiston']);
    fireEvent.click(
      within(screen.getByRole('listbox')).getByRole('option', { name: 'Not chosen' }),
    );
    expect(onChange).toHaveBeenCalledWith('');
    expect(trigger.textContent).toBe('Not chosen');
  });

  it('keeps a value outside the options choosable when asked to', () => {
    render(<Harness initial="Kazakstan" keepUnlisted />);
    const trigger = screen.getByRole('combobox', { name: 'Country' });
    expect(trigger.textContent).toBe('Kazakstan');
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(
      within(screen.getByRole('listbox')).getByRole('option', { name: 'Kazakstan' }),
    ).not.toBeNull();
  });

  it('is submitted by a plain form under its name, the empty choice as ""', () => {
    render(
      <form aria-label="Onboarding">
        <SelectField
          aria-label="Country"
          name="country"
          defaultValue=""
          options={COUNTRIES}
          emptyLabel="Not chosen"
        />
      </form>,
    );
    const form = screen.getByRole('form', { name: 'Onboarding' });
    if (!(form instanceof HTMLFormElement)) {
      throw new Error('not a form');
    }
    expect(new FormData(form).get('country')).toBe('');
    choose(screen.getByRole('combobox', { name: 'Country' }), 'Qozogʻiston');
    expect(new FormData(form).get('country')).toBe('kz');
    choose(screen.getByRole('combobox', { name: 'Country' }), 'Not chosen');
    expect(new FormData(form).get('country')).toBe('');
  });

  it('shows the placeholder when nothing is chosen and the empty value is no choice', () => {
    render(<SelectField aria-label="Kind" options={COUNTRIES} placeholder="Choose a country" />);
    const trigger = screen.getByRole('combobox', { name: 'Kind' });
    expect(trigger.textContent).toBe('Choose a country');
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(2);
  });
});
