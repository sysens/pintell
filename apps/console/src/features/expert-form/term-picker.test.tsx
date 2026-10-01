import type { NamedRef, Term } from '@pintell/contracts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ExpertFormApi } from './api-context';
import { TermPicker } from './term-picker';
import { fakeExpertFormApi, renderWithApi } from './testing';

const TERMS: Term[] = [
  { id: 'acme', kind: 'organization', name: 'Acme', usage: 3 },
  { id: 'acorn', kind: 'organization', name: 'Acorn Group', usage: 1 },
  { id: 'beta', kind: 'organization', name: 'Beta Ltd', usage: 0 },
];

function termsApi(getOrCreate?: ExpertFormApi['terms']['getOrCreate']) {
  const list = vi.fn<ExpertFormApi['terms']['list']>((params) => {
    const q = params.q?.toLowerCase();
    return Promise.resolve({
      items: TERMS.filter((term) => q === undefined || term.name.toLowerCase().includes(q)),
    });
  });
  return fakeExpertFormApi({ terms: getOrCreate === undefined ? { list } : { list, getOrCreate } });
}

function MultiplePicker({
  initial = [],
  onSubmit,
}: {
  initial?: NamedRef[];
  onSubmit: () => void;
}) {
  const [value, setValue] = useState<NamedRef[]>(initial);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <span id="picker-label">Organizations</span>
      <TermPicker
        kind="organization"
        multiple
        labelledBy="picker-label"
        value={value}
        onChange={setValue}
      />
    </form>
  );
}

function renderPicker(api: ExpertFormApi, initial?: NamedRef[]) {
  const onSubmit = vi.fn();
  const outerKeyDown = vi.fn();
  renderWithApi(
    <div onKeyDown={outerKeyDown}>
      <MultiplePicker initial={initial} onSubmit={onSubmit} />
    </div>,
    api,
  );
  return { input: screen.getByRole('combobox', { name: 'Organizations' }), onSubmit, outerKeyDown };
}

async function openMenu(input: HTMLElement) {
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  await screen.findByRole('option', { name: /^Acme/ });
  return screen.getAllByRole('option');
}

const activeOption = (input: HTMLElement) =>
  document.getElementById(input.getAttribute('aria-activedescendant') ?? '');

describe('TermPicker keyboard', () => {
  it('opens with the arrow keys and cycles through the options, wrapping at both ends', async () => {
    const { input } = renderPicker(termsApi());
    expect(input.getAttribute('aria-expanded')).toBe('false');

    const options = await openMenu(input);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(options).toHaveLength(3);
    expect(activeOption(input)).toBe(options[0]);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(activeOption(input)).toBe(options[1]);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(activeOption(input)).toBe(options[0]);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(activeOption(input)).toBe(options[2]);
  });

  it('picks the active option with Enter and never submits the surrounding form', async () => {
    const { input, onSubmit } = renderPicker(termsApi());
    await openMenu(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });

    const notCancelled = fireEvent.keyDown(input, { key: 'Enter' });

    expect(notCancelled).toBe(false);
    expect(screen.getByRole('button', { name: 'Remove Acorn Group' })).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    // With the menu closed Enter is still swallowed.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes only the menu on Escape, keeping the key from surrounding handlers', async () => {
    const { input, outerKeyDown } = renderPicker(termsApi());
    await openMenu(input);
    outerKeyDown.mockClear();

    expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(false);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(outerKeyDown).not.toHaveBeenCalled();

    // Once the menu is closed, Escape belongs to the page again.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(outerKeyDown).toHaveBeenCalledTimes(1);
  });

  it('removes the last chip with Backspace in an empty input only', () => {
    const { input } = renderPicker(termsApi(), [
      { id: 'acme', name: 'Acme' },
      { id: 'beta', name: 'Beta Ltd' },
    ]);

    fireEvent.change(input, { target: { value: 'x' } });
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(screen.getByRole('button', { name: 'Remove Beta Ltd' })).toBeTruthy();

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(screen.queryByRole('button', { name: 'Remove Beta Ltd' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Acme' })).toBeTruthy();
  });
});

describe('TermPicker get-or-create', () => {
  it('offers “Add” only when no result or chosen value has the folded name', async () => {
    const api = termsApi();
    const { input } = renderPicker(api, [{ id: 'beta', name: 'Beta Ltd' }]);
    await openMenu(input);

    fireEvent.change(input, { target: { value: '  ACME  ' } });
    await waitFor(() => {
      expect(api.terms.list).toHaveBeenLastCalledWith(
        { kind: 'organization', q: 'ACME', limit: 20 },
        expect.anything(),
      );
    });
    await screen.findByRole('option', { name: /^Acme/ });
    expect(screen.queryByRole('option', { name: /^Add/ })).toBeNull();

    // Matches the chip after folding case and spaces: nothing to add.
    fireEvent.change(input, { target: { value: 'beta   LTD' } });
    await screen.findByText('No matches.');
    expect(screen.queryByRole('option', { name: /^Add/ })).toBeNull();

    fireEvent.change(input, { target: { value: 'Acme   Holdings ' } });
    expect(await screen.findByRole('option', { name: 'Add “Acme Holdings”' })).toBeTruthy();
  });

  it('adds a missing value through getOrCreate and selects the returned term', async () => {
    const getOrCreate = vi.fn<ExpertFormApi['terms']['getOrCreate']>(() =>
      Promise.resolve({
        term: { id: 'acme-holdings', kind: 'organization', name: 'Acme Holdings', usage: 0 },
        created: true,
      }),
    );
    const { input, onSubmit } = renderPicker(termsApi(getOrCreate));
    await openMenu(input);
    fireEvent.change(input, { target: { value: 'acme holdings' } });
    await screen.findByRole('option', { name: 'Add “acme holdings”' });

    // The add option is the last one; ArrowUp from the first wraps to it.
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });

    await screen.findByRole('button', { name: 'Remove Acme Holdings' });
    expect(getOrCreate).toHaveBeenCalledWith({ kind: 'organization', name: 'acme holdings' });
    expect((input as HTMLInputElement).value).toBe('');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
