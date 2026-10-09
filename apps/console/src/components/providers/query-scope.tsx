'use client';

import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Whose data the browser cache may hold: the signed-in operator, or nobody.
 * Console data depends on the operator's own modules, never on an active
 * organization, so an organization switch elsewhere does not reset it.
 * Undefined while Clerk has not said (loading, or mid sign-out).
 */
export function cacheOwner(userId: string | null | undefined): string | undefined {
  if (userId === undefined) {
    return undefined;
  }
  return userId ?? 'signed-out';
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
 * One query cache per operator. Query keys name no user, so a cache that
 * outlived a sign-out would show the next operator the last one's screens. On
 * a change everything below remounts on an empty client (observers stay bound
 * to the client they mounted with), and the retired client is cleared, which
 * cancels its fetches. Clerk's first answer adopts the cache instead, so a page
 * never renders twice only because Clerk finished loading.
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
    // the new operator's screen from the old operator's cache.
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
