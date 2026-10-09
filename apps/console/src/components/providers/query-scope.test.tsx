import { QueryClient, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { cacheOwner, QueryScope } from './query-scope';

function newClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
}

function Probe({ load }: { load: () => Promise<string> }) {
  const access = useQuery({ queryKey: ['console', 'access'], queryFn: load });
  return <p>{access.data ?? 'loading'}</p>;
}

describe('cacheOwner', () => {
  it('is the operator, a signed-out visitor, or undecided while Clerk loads', () => {
    expect(cacheOwner('user_a')).toBe('user_a');
    expect(cacheOwner(null)).toBe('signed-out');
    expect(cacheOwner(undefined)).toBeUndefined();
  });
});

describe('QueryScope', () => {
  it('never shows one operator the cached screens of the last', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('modules of A');
    const tree = (owner: string | undefined) => (
      <QueryScope owner={owner} createClient={newClient}>
        <Probe load={load} />
      </QueryScope>
    );
    const view = render(tree(undefined));
    view.rerender(tree('user_a'));
    expect(await screen.findByText('modules of A')).toBeDefined();
    expect(load).toHaveBeenCalledTimes(1);

    load.mockResolvedValueOnce('modules of B');
    view.rerender(tree(undefined));
    expect(screen.getByText('modules of A')).toBeDefined();
    view.rerender(tree('user_b'));
    expect(screen.getByText('loading')).toBeDefined();
    expect(await screen.findByText('modules of B')).toBeDefined();
  });
});
