import { QueryClient, useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { useEffect, useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { cacheOwner, QueryScope } from './query-scope';

function newClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
}

/** Shows what the cache holds for `['me']`, with a counter that only survives while mounted. */
function Probe({ load, onUnmount }: { load: () => Promise<string>; onUnmount: () => void }) {
  const me = useQuery({ queryKey: ['me'], queryFn: load });
  const [clicks, setClicks] = useState(0);
  useEffect(() => onUnmount, [onUnmount]);
  return (
    <button
      type="button"
      onClick={() => {
        setClicks((count) => count + 1);
      }}
    >
      {`${me.data ?? 'loading'}/${String(clicks)}`}
    </button>
  );
}

function harness(load: () => Promise<string>) {
  const onUnmount = vi.fn();
  const createClient = vi.fn(newClient);
  const tree = (owner: string | undefined): ReactNode => (
    <QueryScope owner={owner} createClient={createClient}>
      <Probe load={load} onUnmount={onUnmount} />
    </QueryScope>
  );
  return { onUnmount, createClient, tree };
}

async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('cacheOwner', () => {
  it('names the user and the active organization, or a signed-out visitor', () => {
    expect(cacheOwner('user_a', 'org_1')).toBe('user_a:org_1');
    expect(cacheOwner('user_a', 'org_2')).not.toBe(cacheOwner('user_a', 'org_1'));
    expect(cacheOwner('user_a', null)).toBe('user_a:');
    expect(cacheOwner(null, null)).toBe('signed-out');
    expect(cacheOwner(undefined, undefined)).toBeUndefined();
  });
});

describe('QueryScope', () => {
  it('starts the next owner on an empty cache and remounts the page below', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('Alice');
    const { onUnmount, createClient, tree } = harness(load);
    const view = render(tree('user_a:org_1'));
    await screen.findByRole('button', { name: 'Alice/0' });
    act(() => {
      screen.getByRole('button').click();
    });
    expect(screen.getByRole('button').textContent).toBe('Alice/1');

    load.mockResolvedValueOnce('Bob');
    view.rerender(tree('user_b:org_1'));
    // Never Alice's answer under Bob's session, and none of Alice's page state.
    expect(screen.getByRole('button').textContent).toBe('loading/0');
    expect(await screen.findByRole('button', { name: 'Bob/0' })).toBeDefined();
    expect(onUnmount).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledTimes(2);
  });

  it('treats an organization switch as a new owner', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValue('org data');
    const { tree } = harness(load);
    const view = render(tree('user_a:org_1'));
    await screen.findByRole('button', { name: 'org data/0' });
    view.rerender(tree('user_a:org_2'));
    await screen.findByRole('button', { name: 'org data/0' });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps the cache and the page while Clerk loads or is between sessions', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValue('Alice');
    const { onUnmount, createClient, tree } = harness(load);
    const view = render(tree(undefined));
    await screen.findByRole('button', { name: 'Alice/0' });
    act(() => {
      screen.getByRole('button').click();
    });
    view.rerender(tree('signed-out'));
    view.rerender(tree(undefined));
    view.rerender(tree('signed-out'));
    expect(screen.getByRole('button').textContent).toBe('Alice/1');
    expect(onUnmount).not.toHaveBeenCalled();
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('clears the retired cache and cancels what it was still fetching', async () => {
    let aborted = false;
    const clients: QueryClient[] = [];
    const createClient = () => {
      const client = newClient();
      clients.push(client);
      return client;
    };
    const pending = ({ signal }: { signal: AbortSignal }) =>
      new Promise<string>((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          aborted = true;
          reject(new DOMException('Cancelled', 'AbortError'));
        });
      });
    function Slow() {
      useQuery({ queryKey: ['me'], queryFn: pending });
      return null;
    }
    const tree = (owner: string) => (
      <QueryScope owner={owner} createClient={createClient}>
        <Slow />
      </QueryScope>
    );
    const view = render(tree('user_a:org_1'));
    await settle();
    view.rerender(tree('signed-out'));
    await settle();
    expect(aborted).toBe(true);
    expect(clients).toHaveLength(2);
    expect(clients[0]?.getQueryCache().getAll()).toEqual([]);
    expect(clients[1]?.getQueryCache().find({ queryKey: ['me'] })).toBeDefined();
  });
});
