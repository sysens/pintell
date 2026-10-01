import type { ExpertCategory } from '@pintell/contracts';
import { fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ExpertFormApi } from './api-context';
import { ExpertCreateFlow } from './expert-create-flow';
import { fakeExpertFormApi, renderWithApi } from './testing';

const STAMP = '2026-01-01T00:00:00.000Z';

function category(id: string, name: string, isActive: boolean, position: number): ExpertCategory {
  return { id, name, isActive, position, expertCount: 2, createdAt: STAMP, updatedAt: STAMP };
}

const CATEGORIES = [
  category('energy', 'Energy', true, 2),
  category('retired', 'Retired seat', false, 0),
  category('water', 'Water', true, 1),
];

/** The URL's `?category=` played by state, as the route view does with the address. */
function CreateFlow({ initial }: { initial?: string }) {
  const [categoryId, setCategoryId] = useState(initial);
  return (
    <ExpertCreateFlow
      categoryId={categoryId}
      onCategoryChange={setCategoryId}
      onSaved={vi.fn()}
      onLeave={vi.fn()}
    />
  );
}

function renderFlow(items: ExpertCategory[], initial?: string) {
  const list = vi.fn<ExpertFormApi['categories']['list']>(() => Promise.resolve({ items }));
  renderWithApi(<CreateFlow initial={initial} />, fakeExpertFormApi({ categories: { list } }));
}

describe('ExpertCreateFlow', () => {
  it('asks for an active category first and keeps the form closed until one is chosen', async () => {
    renderFlow(CATEGORIES);

    const list = await screen.findByRole('list', { name: 'Active categories' });
    const choices = within(list).getAllByRole('button');
    // Active only, in their configured order.
    expect(choices.map((choice) => choice.textContent)).toEqual([
      'Water2 experts',
      'Energy2 experts',
    ]);
    expect(screen.queryByText('Retired seat')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Full name' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add expert' })).toBeNull();

    fireEvent.click(within(list).getByRole('button', { name: /Energy/ }));

    expect(await screen.findByRole('textbox', { name: 'Full name' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Active categories' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Energy');
    expect(screen.getByRole('button', { name: 'Add expert' })).toBeTruthy();
  });

  it('opens the form straight away for an active category in the address', async () => {
    renderFlow(CATEGORIES, 'water');
    expect(await screen.findByRole('textbox', { name: 'Full name' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Water');
  });

  it('does not open the form for an inactive category in the address', async () => {
    renderFlow(CATEGORIES, 'retired');

    expect(
      await screen.findByText('The category in the link is not active. Choose another one.'),
    ).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Active categories' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Full name' })).toBeNull();
  });

  it('points to the category screen when no category is active', async () => {
    renderFlow([category('retired', 'Retired seat', false, 0)]);

    expect(await screen.findByText('There are no active categories.')).toBeTruthy();
    const manage = screen.getByRole('link', { name: 'Manage categories' });
    expect(manage.getAttribute('href')).toBe('/experts/categories');
    expect(screen.queryByRole('textbox', { name: 'Full name' })).toBeNull();
  });
});
