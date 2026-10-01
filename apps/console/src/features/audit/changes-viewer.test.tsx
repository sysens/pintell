import type { JsonObject } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { ChangesSheet, ChangesView } from './changes-viewer';

function renderIntl(node: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      {node}
    </NextIntlClientProvider>,
  );
}

function rowOf(field: string): HTMLElement {
  const cell = screen.getByRole('cell', { name: field });
  const row = cell.closest('tr');
  if (row === null) {
    throw new Error(`No row for ${field}`);
  }
  return row;
}

describe('ChangesView', () => {
  it('shows before/after records as a table, one row per field', () => {
    renderIntl(
      <ChangesView
        changes={{
          before: { status: 'pending', note: null, seats: 3 },
          after: { status: 'confirmed', note: 'Documents checked', seats: 3 },
        }}
      />,
    );
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent);
    expect(headers).toEqual(['Field', 'Before', 'After']);
    const status = within(rowOf('status')).getAllByRole('cell');
    expect(status.map((cell) => cell.textContent)).toEqual(['status', 'pending', 'confirmed']);
    const note = within(rowOf('note')).getAllByRole('cell');
    expect(note.map((cell) => cell.textContent)).toEqual(['note', 'null', 'Documents checked']);
    expect(rowOf('status').getAttribute('data-changed')).toBe('true');
    expect(rowOf('seats').getAttribute('data-changed')).toBe('false');
  });

  it('pretty-prints nested values and marks fields missing on one side', () => {
    const { container } = renderIntl(
      <ChangesView
        changes={{
          before: { plan: { name: 'trial', limit: 1000 } },
          after: { plan: { name: 'standard', limit: 5000 }, tags: ['a', 'b'] },
        }}
      />,
    );
    const blocks = [...container.querySelectorAll('pre')].map((pre) => pre.textContent);
    expect(blocks).toContain(JSON.stringify({ name: 'standard', limit: 5000 }, null, 2));
    expect(blocks).toContain(JSON.stringify(['a', 'b'], null, 2));
    expect(within(rowOf('tags')).getAllByRole('cell')[1]?.textContent).toBe('—');
  });

  it('renders recorded strings as text, never as markup', () => {
    const payload = '<img src=x onerror="alert(1)"><b>bold</b>';
    const { container } = renderIntl(
      <ChangesView changes={{ before: { name: 'Acme' }, after: { name: payload } }} />,
    );
    expect(screen.getByText(payload)).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
  });

  it('shows a whole-value change and the other recorded keys', () => {
    const { container } = renderIntl(
      <ChangesView changes={{ before: 'pending', after: 'confirmed', note: 'ok' }} />,
    );
    const cells = within(rowOf('Value')).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent)).toEqual(['Value', 'pending', 'confirmed']);
    expect(screen.getByRole('heading', { name: 'Other details' })).toBeTruthy();
    expect(container.querySelector('pre')?.textContent).toBe(
      JSON.stringify({ note: 'ok' }, null, 2),
    );
  });

  it('pretty-prints metadata without before/after as JSON text', () => {
    const changes: JsonObject = {
      roleId: 'role_1',
      modules: ['audit', 'queues'],
      note: '<i>x</i>',
    };
    const { container } = renderIntl(<ChangesView changes={changes} />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(container.querySelector('pre')?.textContent).toBe(JSON.stringify(changes, null, 2));
    expect(container.querySelector('i')).toBeNull();
  });
});

describe('ChangesSheet', () => {
  it('opens the changes from a labelled button and offers the JSON to copy', () => {
    renderIntl(
      <ChangesSheet
        changes={{ before: { plan: 'trial' }, after: { plan: 'standard' } }}
        action="organization.plan_change"
        time="24 Sept 2026, 10:15"
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'View the changes recorded for organization.plan_change',
      }),
    );
    const sheet = screen.getByRole('dialog', { name: 'Recorded changes' });
    expect(within(sheet).getByText('organization.plan_change, 24 Sept 2026, 10:15')).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Copy JSON' })).toBeTruthy();
    expect(within(rowOf('plan')).getAllByRole('cell')[2]?.textContent).toBe('standard');
  });
});
