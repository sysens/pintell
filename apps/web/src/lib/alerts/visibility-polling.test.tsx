import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useVisibilityPolling } from './visibility-polling';

let state: DocumentVisibilityState = 'visible';

function setVisibility(next: DocumentVisibilityState): void {
  state = next;
  document.dispatchEvent(new Event('visibilitychange'));
}

function Poller({ poll, enabled = true }: { poll: () => void; enabled?: boolean }) {
  useVisibilityPolling(poll, 60_000, enabled);
  return null;
}

describe('notification bell polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls on its interval while the tab is visible', () => {
    const poll = vi.fn();
    render(<Poller poll={poll} />);
    act(() => {
      vi.advanceTimersByTime(180_000);
    });
    expect(poll).toHaveBeenCalledTimes(3);
  });

  it('pauses while the tab is hidden and polls at once when it comes back', () => {
    const poll = vi.fn();
    render(<Poller poll={poll} />);
    act(() => {
      setVisibility('hidden');
      vi.advanceTimersByTime(600_000);
    });
    expect(poll).not.toHaveBeenCalled();
    act(() => {
      setVisibility('visible');
    });
    expect(poll).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it('does not poll when disabled (signed-out or refused)', () => {
    const poll = vi.fn();
    render(<Poller poll={poll} enabled={false} />);
    act(() => {
      vi.advanceTimersByTime(300_000);
      setVisibility('hidden');
      setVisibility('visible');
    });
    expect(poll).not.toHaveBeenCalled();
  });

  it('stops for good on unmount', () => {
    const poll = vi.fn();
    const { unmount } = render(<Poller poll={poll} />);
    unmount();
    act(() => {
      vi.advanceTimersByTime(300_000);
    });
    expect(poll).not.toHaveBeenCalled();
  });
});
