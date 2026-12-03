import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useChatHandoff } from '@/lib/chat/handoff-store';
import { routerPush } from '@/testing/navigation-mock';
import { renderWithIntl } from '@/testing/render';

import { TenderChatLauncher } from './tender-chat-launcher';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const LABELS = {
  title: 'Ask about this tender',
  label: 'Your question',
  placeholder: 'For example: what experience does the bidder need?',
  submit: 'Ask in the chat',
  hint: 'Enter sends, Shift+Enter starts a new line.',
};

function box(): HTMLElement {
  renderWithIntl(<TenderChatLauncher tenderId="ADB-CSRN-120809" labels={LABELS} />);
  const input = screen.getByLabelText('Your question');
  fireEvent.change(input, { target: { value: 'What experience does the expert need?' } });
  return input;
}

describe('TenderChatLauncher', () => {
  beforeEach(() => {
    routerPush.mockClear();
  });

  it('sends the question on Enter, as the chat’s own box does', () => {
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(routerPush).toHaveBeenCalledWith('/chat?notice=ADB-CSRN-120809');
    expect(useChatHandoff.getState().take('ADB-CSRN-120809')).toEqual({
      noticeId: 'ADB-CSRN-120809',
      question: 'What experience does the expert need?',
    });
  });

  it('keeps Shift+Enter for a new line', () => {
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true });
    expect(routerPush).not.toHaveBeenCalled();
    expect(useChatHandoff.getState().take('ADB-CSRN-120809')).toBeNull();
  });
});
