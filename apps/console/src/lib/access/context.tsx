'use client';

import type { ConsoleModule } from '@pintell/contracts';
import { createContext, useContext, type ReactNode } from 'react';

import { canOpenModule } from '../nav/filter';
import type { ConsoleAccess } from './access';

const ConsoleAccessContext = createContext<ConsoleAccess | null>(null);

export function ConsoleAccessProvider({
  access,
  children,
}: {
  access: ConsoleAccess;
  children: ReactNode;
}) {
  return <ConsoleAccessContext.Provider value={access}>{children}</ConsoleAccessContext.Provider>;
}

export function useConsoleAccess(): ConsoleAccess {
  const access = useContext(ConsoleAccessContext);
  if (access === null) {
    throw new Error('useConsoleAccess must be used inside the console layout.');
  }
  return access;
}

/** Whether controls that call a module's endpoints should be offered (the API decides). */
export function useHasModule(module: ConsoleModule): boolean {
  return canOpenModule(useConsoleAccess(), module);
}
