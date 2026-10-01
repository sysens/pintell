import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TYPING_DELAY_MS, useTypedQuery } from './use-typed-query';

type Commit = (query: string | undefined, options: { replace: boolean }) => void;

function setup(initial: string | undefined) {
  const commit = vi.fn<Commit>();
  const hook = renderHook(({ current }) => useTypedQuery(current, commit), {
    initialProps: { current: initial },
  });
  return { commit, hook };
}

describe('useTypedQuery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('commits once typing pauses, replacing the history entry', () => {
    const { commit, hook } = setup(undefined);
    act(() => {
      hook.result.current.type('ro');
      vi.advanceTimersByTime(100);
      hook.result.current.type('  road ');
    });
    expect(commit).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(TYPING_DELAY_MS);
    });
    expect(commit).toHaveBeenCalledExactlyOnceWith('road', { replace: true });
  });

  it('commits Enter at once as a new entry, and never the same words twice', () => {
    const { commit, hook } = setup('road');
    act(() => {
      hook.result.current.submit('road');
      hook.result.current.submit('bridge');
    });
    expect(commit).toHaveBeenCalledExactlyOnceWith('bridge', { replace: false });
  });

  it('keeps the field when its own searches come back, even out of order', () => {
    const { hook } = setup(undefined);
    act(() => {
      hook.result.current.submit('ro');
      hook.result.current.submit('road');
    });
    hook.rerender({ current: 'ro' });
    hook.rerender({ current: 'road' });
    expect(hook.result.current.generation).toBe(0);
  });

  it('resets the field when the words change for another reason', () => {
    const { commit, hook } = setup('road');
    hook.rerender({ current: undefined });
    expect(hook.result.current.generation).toBe(1);
    act(() => {
      hook.result.current.submit('');
    });
    expect(commit).not.toHaveBeenCalled();
  });

  it('drops a pending search when the field goes away', () => {
    const { commit, hook } = setup(undefined);
    act(() => {
      hook.result.current.type('road');
    });
    hook.unmount();
    act(() => {
      vi.advanceTimersByTime(TYPING_DELAY_MS * 2);
    });
    expect(commit).not.toHaveBeenCalled();
  });
});
