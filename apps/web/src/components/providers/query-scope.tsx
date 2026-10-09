'use client';

import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Whose data the browser cache may hold: one user in one active organization,
 * or a signed-out visitor. Undefined while Clerk has not said: still loading,
 * or between the two sessions of a sign-out or an organization switch.
 */
export function cacheOwner(
  userId: string | null | undefined,
  orgId: string | null | undefined,
): string | undefined {
  if (userId === undefined) {
    return undefined;
  }
  return userId === null ? 'signed-out' : `${userId}:${orgId ?? ''}`;
}

interface Scope {
  owner: string | undefined;
  client: QueryClient;
  /** Counts changes of owner: the key that remounts everything below. */
  generation: number;
}

export interface QueryScopeProps {
  owner: string | undefined;
  createClient: () => QueryClient;
  children: ReactNode;
}

/**
 * One query cache per owner. Query keys name no user or organization (`['me']`,
 * a tender's verdicts), so a cache that outlived a sign-out, a change of user or
 * an organization switch would show the next owner the last one's data. On a
 * change everything below remounts on an empty client: observers stay bound to
 * the client they mounted with, and component state (a half-edited declaration,
 * an upload in flight) belongs to the old owner as much as the cache does.
 * Unmounting aborts uploads (their hook's cleanup); the retired client is
 * cleared, which cancels its fetches. Clerk's first answer adopts the cache
 * instead, so a page never renders twice only because Clerk finished loading.
 */
export function QueryScope({ owner, createClient, children }: QueryScopeProps) {
  const [scope, setScope] = useState<Scope>(() => ({
    owner,
    client: createClient(),
    generation: 0,
  }));
  let current = scope;
  if (owner !== undefined && owner !== scope.owner) {
    // Adjusted during render, not in an effect: the children must never render
    // the new owner's page from the old owner's cache, not even for one commit.
    current =
      scope.owner === undefined
        ? { ...scope, owner }
        : { owner, client: createClient(), generation: scope.generation + 1 };
    setScope(current);
  }

  const mounted = useRef(current.client);
  useEffect(() => {
    if (mounted.current !== current.client) {
      mounted.current.clear();
      mounted.current = current.client;
    }
  }, [current.client]);

  return (
    <QueryClientProvider key={current.generation} client={current.client}>
      {children}
    </QueryClientProvider>
  );
}
