import { ApiRequestError } from '@pintell/api-client';
import type { ConsoleModule, ConsoleRole, ConsoleUser } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ConsoleAccessProvider } from '@/lib/access/context';

import { RemoveMemberButton } from './remove-member-button';
import type { OperatorRoles } from './self-impact';
import type { AccessMutation } from './use-access-mutations';

type Mutate = AccessMutation<ConsoleUser>['mutate'];

/** Radix measures the checkbox with ResizeObserver, which jsdom does not implement. */
class NoResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', NoResizeObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

function role(id: string, name: string, modules: ConsoleModule[]): ConsoleRole {
  return {
    id,
    name,
    description: null,
    modules,
    memberCount: 2,
    createdAt: '2026-09-01T08:00:00.000Z',
    updatedAt: '2026-09-01T08:00:00.000Z',
  };
}

function user(id: string, fullName: string): ConsoleUser {
  return {
    id,
    email: `${id}@example.com`,
    fullName,
    imageUrl: null,
    isSuperAdmin: false,
    roles: [{ id: 'ops', name: 'Operations' }],
    modules: ['dashboard', 'queues', 'system'],
    lastSignInAt: null,
    deactivatedAt: null,
    createdAt: '2026-08-01T08:00:00.000Z',
  };
}

const OPS = role('ops', 'Operations', ['dashboard', 'queues', 'system']);
const VENDORS = role('vendors', 'Vendors', ['dashboard', 'organizations']);
const ROLES = [OPS, VENDORS];
const OPERATOR: OperatorRoles = { userId: 'user_me', roleIds: ['ops', 'vendors'] };
const ME = user('user_me', 'Ada Operator');
const COLLEAGUE = user('user_bo', 'Bo Colleague');

function stub(overrides: Partial<AccessMutation<ConsoleUser>> = {}): AccessMutation<ConsoleUser> {
  return { mutate: vi.fn<Mutate>(), reset: vi.fn(), isPending: false, error: null, ...overrides };
}

function view(member: ConsoleUser, mutation: AccessMutation<ConsoleUser>) {
  return (
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <ConsoleAccessProvider
        access={{
          userId: 'user_me',
          email: 'user_me@example.com',
          fullName: 'Ada Operator',
          modules: [],
          isSuperAdmin: false,
        }}
      >
        <RemoveMemberButton
          role={OPS}
          member={member}
          operator={OPERATOR}
          roles={ROLES}
          mutation={mutation}
        />
      </ConsoleAccessProvider>
    </NextIntlClientProvider>
  );
}

function openDialog(name: string): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: `Remove ${name} from the role` }));
  return screen.getByRole('alertdialog', { name: `Remove ${name} from “Operations”?` });
}

describe('RemoveMemberButton (self-lockout guard)', () => {
  it('warns operators removing themselves and waits for the acknowledgement', () => {
    const mutate = vi.fn<Mutate>();
    render(view(ME, stub({ mutate })));

    const dialog = openDialog('Ada Operator');
    expect(within(dialog).getByText('This changes your own access')).toBeTruthy();
    expect(
      within(dialog).getByText('Your roles would no longer open: Queues and System.'),
    ).toBeTruthy();
    const confirm = within(dialog).getByRole('button', { name: 'Remove' });
    expect(confirm).toHaveProperty('disabled', true);
    fireEvent.click(confirm);
    expect(mutate).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole('checkbox', {
        name: 'I understand that this changes my own access.',
      }),
    );
    expect(confirm).toHaveProperty('disabled', false);
    fireEvent.click(confirm);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]?.[0]).toBe(ME);
  });

  it('asks the acknowledgement again after the dialog was cancelled', () => {
    render(view(ME, stub()));
    let dialog = openDialog('Ada Operator');
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    dialog = openDialog('Ada Operator');
    expect(within(dialog).getByRole('button', { name: 'Remove' })).toHaveProperty('disabled', true);
  });

  it('asks a plain confirmation when the member is someone else', () => {
    const mutate = vi.fn<Mutate>((_member, options) => {
      options?.onSuccess?.();
    });
    render(view(COLLEAGUE, stub({ mutate })));

    const dialog = openDialog('Bo Colleague');
    expect(within(dialog).queryByText('This changes your own access')).toBeNull();
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(mutate.mock.calls[0]?.[0]).toBe(COLLEAGUE);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('shows a self_access_locked refusal inside the dialog and keeps it open', () => {
    const mutate = vi.fn<Mutate>();
    const { rerender } = render(view(ME, stub({ mutate })));
    const dialog = openDialog('Ada Operator');
    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    const refusal = new ApiRequestError({
      code: 'self_access_locked',
      status: 409,
      message: 'You cannot remove your own access.',
      requestId: 'req_42',
    });
    rerender(view(ME, stub({ mutate, error: refusal })));

    const alert = within(screen.getByRole('alertdialog')).getByRole('alert');
    expect(within(alert).getByText('The change was refused')).toBeTruthy();
    expect(
      within(alert).getByText('You cannot remove your own access to this section.'),
    ).toBeTruthy();
    expect(within(alert).getByText('Reference: req_42')).toBeTruthy();
    expect(screen.getByRole('alertdialog')).toBe(dialog);
  });

  it('does not show other failures inline (the toast reports them)', () => {
    const conflict = new ApiRequestError({ code: 'conflict', status: 409, message: 'Conflict' });
    render(view(COLLEAGUE, stub({ error: conflict })));
    const dialog = openDialog('Bo Colleague');
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });
});
