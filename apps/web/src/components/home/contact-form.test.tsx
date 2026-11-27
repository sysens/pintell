import { ApiRequestError } from '@pintell/api-client';
import { getMessages } from '@pintell/i18n';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';

import { ContactForm } from './contact-form';

vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const labels = getMessages('en').webHome.gate.form;
const send = vi.fn<(body: object) => Promise<void>>();

function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function renderForm(): void {
  render(<ContactForm locale="ru" labels={labels} />);
}

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue(undefined);
  apiStub.client = { contact: { send } };
});

describe('ContactForm', () => {
  it('sends the name, the address, the description and the page language, then thanks', async () => {
    renderForm();
    fill(labels.name, ' Jane Doe ');
    fill(labels.email, ' jane@pearl.test ');
    fill(labels.message, 'We bid on ADB roads.');
    fireEvent.click(screen.getByRole('button', { name: labels.submit }));

    await waitFor(() => {
      expect(screen.getByText(labels.sentTitle)).toBeTruthy();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toEqual({
      name: 'Jane Doe',
      email: 'jane@pearl.test',
      message: 'We bid on ADB roads.',
      locale: 'ru',
      website: '',
    });
    expect(screen.queryByRole('button', { name: labels.submit })).toBeNull();
  });

  it('accepts a form without a description', async () => {
    renderForm();
    fill(labels.name, 'Jane Doe');
    fill(labels.email, 'jane@pearl.test');
    fireEvent.click(screen.getByRole('button', { name: labels.submit }));
    await waitFor(() => {
      expect(send).toHaveBeenCalledTimes(1);
    });
    expect(send.mock.calls[0]?.[0]).toMatchObject({ message: '' });
  });

  it('names a missing name and a malformed address, and sends nothing', () => {
    renderForm();
    fill(labels.email, 'jane at pearl');
    fireEvent.click(screen.getByRole('button', { name: labels.submit }));

    expect(screen.getByText(labels.nameRequired)).toBeTruthy();
    expect(screen.getByText(labels.emailInvalid)).toBeTruthy();
    expect(screen.getByLabelText(labels.email).getAttribute('aria-invalid')).toBe('true');
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps the form and says so when the message could not be sent', async () => {
    send.mockRejectedValue(new Error('network'));
    renderForm();
    fill(labels.name, 'Jane Doe');
    fill(labels.email, 'jane@pearl.test');
    fireEvent.click(screen.getByRole('button', { name: labels.submit }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(labels.failed);
    });
    expect(screen.getByRole('button', { name: labels.submit })).toBeTruthy();
  });

  it('tells a visitor past the rate limit to come back later', async () => {
    send.mockRejectedValue(
      new ApiRequestError({ code: 'throttled', status: 429, message: 'Too many requests' }),
    );
    renderForm();
    fill(labels.name, 'Jane Doe');
    fill(labels.email, 'jane@pearl.test');
    fireEvent.click(screen.getByRole('button', { name: labels.submit }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(labels.throttled);
    });
  });

  it('carries a filled trap field to the API, which drops the message', async () => {
    renderForm();
    fill(labels.name, 'Bot');
    fill(labels.email, 'bot@spam.test');
    fill(labels.trap, 'https://spam.test');
    fireEvent.click(screen.getByRole('button', { name: labels.submit }));
    await waitFor(() => {
      expect(send).toHaveBeenCalledTimes(1);
    });
    expect(send.mock.calls[0]?.[0]).toMatchObject({ website: 'https://spam.test' });
  });
});
