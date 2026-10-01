import { getMessages } from '@pintell/i18n';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmActionButton, type ConfirmableMutation } from './confirm-action-button';

interface Variables {
  partitionId: string;
}

type Mutate = ConfirmableMutation<Variables>['mutate'];

function renderButton(mutation: ConfirmableMutation<Variables>) {
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <ConfirmActionButton
        mutation={mutation}
        variables={{ partitionId: 'wb-recent' }}
        label="Reset"
        title="Reset partition “Recent”?"
        description="Its offset and counters are cleared."
        destructive
      />
    </NextIntlClientProvider>,
  );
}

function openDialog(): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  return screen.getByRole('alertdialog', { name: 'Reset partition “Recent”?' });
}

describe('ConfirmActionButton', () => {
  it('asks before acting and does nothing when cancelled', () => {
    const mutate = vi.fn<Mutate>();
    renderButton({ mutate, isPending: false });
    expect(screen.queryByRole('alertdialog')).toBeNull();

    const dialog = openDialog();
    expect(within(dialog).getByText('Its offset and counters are cleared.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(mutate).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('runs the mutation with its variables on confirm and closes when it succeeds', () => {
    const mutate = vi.fn<Mutate>((_variables, options) => {
      options?.onSuccess?.();
    });
    renderButton({ mutate, isPending: false });

    fireEvent.click(within(openDialog()).getByRole('button', { name: 'Reset' }));

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]?.[0]).toEqual({ partitionId: 'wb-recent' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('stays open when the mutation fails, so the operator can retry or cancel', () => {
    const mutate = vi.fn<Mutate>();
    renderButton({ mutate, isPending: false });

    const dialog = openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset' }));

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alertdialog')).toBe(dialog);
  });

  it('shows progress and blocks a second submission while the mutation runs', () => {
    const mutate = vi.fn<Mutate>();
    renderButton({ mutate, isPending: true });

    const dialog = openDialog();
    const working = within(dialog).getByRole('button', { name: 'Working…' });
    expect(working).toHaveProperty('disabled', true);
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveProperty('disabled', true);
    fireEvent.click(working);
    expect(mutate).not.toHaveBeenCalled();
  });
});
