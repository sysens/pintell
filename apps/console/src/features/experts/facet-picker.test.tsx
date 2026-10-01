import { getMessages } from '@pintell/i18n';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { FacetPicker, type FacetPickerProps, type PickerOption } from './facet-picker';

const TEAM_LEADER = { value: 'j1', name: 'Team leader' };
const OPTIONS: PickerOption[] = [
  { value: 'j2', name: 'Hydrologist', count: 12 },
  { value: 'j3', name: 'Procurement specialist', count: 4 },
];

type Callbacks = Pick<FacetPickerProps, 'onSearch' | 'onOpenChange' | 'onPick' | 'onRemove'>;

function callbacks(): Callbacks {
  return {
    onSearch: vi.fn<FacetPickerProps['onSearch']>(),
    onOpenChange: vi.fn<FacetPickerProps['onOpenChange']>(),
    onPick: vi.fn<FacetPickerProps['onPick']>(),
    onRemove: vi.fn<FacetPickerProps['onRemove']>(),
  };
}

function picker(options: readonly PickerOption[], handlers: Callbacks) {
  return (
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <FacetPicker
        label="Job"
        selected={[TEAM_LEADER]}
        options={options}
        status="ready"
        formatCount={String}
        {...handlers}
      />
    </NextIntlClientProvider>
  );
}

describe('FacetPicker', () => {
  it('picks with the keyboard: arrows move, Enter picks, Escape closes', () => {
    const handlers = callbacks();
    render(picker(OPTIONS, handlers));
    const input = screen.getByRole('combobox', { name: 'Job' });

    fireEvent.focus(input);
    expect(handlers.onOpenChange).toHaveBeenLastCalledWith(true);
    const list = screen.getByRole('listbox', { name: 'Job' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Hydrologist12', 'Procurement specialist4']);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const active = screen.getByRole('option', { name: /Procurement specialist/ });
    expect(active.getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(active.id);

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(handlers.onPick).toHaveBeenCalledWith(OPTIONS[1]);

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('reports typed text for the type-ahead search', () => {
    const handlers = callbacks();
    render(picker(OPTIONS, handlers));
    fireEvent.change(screen.getByRole('combobox', { name: 'Job' }), { target: { value: 'hyd' } });
    expect(handlers.onSearch).toHaveBeenLastCalledWith('hyd');
  });

  it('keeps a chosen value as a chip when the narrowed options no longer contain it', () => {
    const handlers = callbacks();
    const { rerender } = render(picker(OPTIONS, handlers));
    rerender(picker([], handlers));

    const chips = screen.getByRole('list', { name: 'Selected: Job' });
    expect(within(chips).getByText('Team leader')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Team leader' }));
    expect(handlers.onRemove).toHaveBeenCalledWith('j1');
  });

  it('removes the last chip with Backspace in the empty box', () => {
    const handlers = callbacks();
    render(picker(OPTIONS, handlers));
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Job' }), { key: 'Backspace' });
    expect(handlers.onRemove).toHaveBeenCalledWith('j1');
  });

  it('explains an empty list instead of showing nothing', () => {
    const handlers = callbacks();
    render(picker([], handlers));
    const input = screen.getByRole('combobox', { name: 'Job' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'xyz' } });
    expect(screen.getByRole('status').textContent).toBe('No value matches “xyz”.');
  });
});
