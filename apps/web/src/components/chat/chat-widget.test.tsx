import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import ChatWidget from './chat-widget';

const nav = vi.hoisted(() => ({ pathname: '/tenders/OP00312345' }));

vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/testing/navigation-mock')),
  usePathname: () => nav.pathname,
}));

vi.mock('./chat-widget-panel', () => ({
  default: ({ noticeId }: { noticeId: string | null }) => (
    <p>thread about {noticeId ?? 'the archive'}</p>
  ),
}));

function openWidget(): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: 'Ask the archive' }));
  return screen.getByRole('dialog');
}

describe('ChatWidget', () => {
  beforeEach(() => {
    nav.pathname = '/tenders/OP00312345';
  });

  it('opens a labelled panel scoped to the tender page it was opened on', async () => {
    renderWithIntl(<ChatWidget />);
    const dialog = openWidget();
    expect(dialog.getAttribute('aria-labelledby')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Ask the archive' })).toBeTruthy();
    expect(screen.getByText('Answering about this tender')).toBeTruthy();
    expect(await screen.findByText('thread about OP00312345')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open in full view' }).getAttribute('href')).toBe(
      '/chat?notice=OP00312345',
    );
  });

  it('asks the whole archive away from a tender page', async () => {
    nav.pathname = '/awards';
    renderWithIntl(<ChatWidget />);
    openWidget();
    expect(screen.getByText('Answering across the whole archive')).toBeTruthy();
    expect(await screen.findByText('thread about the archive')).toBeTruthy();
  });

  it('closes on Escape and gives focus back to its button', async () => {
    renderWithIntl(<ChatWidget />);
    const dialog = openWidget();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ask the archive' }));
  });

  it('stays off the chat’s own pages', () => {
    nav.pathname = '/chat';
    renderWithIntl(<ChatWidget />);
    expect(screen.queryByRole('button', { name: 'Ask the archive' })).toBeNull();
  });
});
