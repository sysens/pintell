'use client';

import type { ApiClient } from '@pintell/api-client';
import { createContext, useContext, type ReactNode } from 'react';

type ConsoleApi = ApiClient['console'];

/**
 * The console calls the expert form makes. The route views hand in the signed-in client
 * (`useApi`); tests hand in fakes, so no module has to be mocked.
 */
export interface ExpertFormApi {
  categories: Pick<ConsoleApi['expertCategories'], 'list'>;
  terms: Pick<ConsoleApi['terms'], 'list' | 'getOrCreate'>;
  experts: Pick<ConsoleApi['experts'], 'get' | 'create' | 'replace' | 'photoUpload' | 'match'>;
}

const ExpertFormApiContext = createContext<ExpertFormApi | null>(null);

export function ExpertFormApiProvider({
  api,
  children,
}: {
  api: ExpertFormApi;
  children: ReactNode;
}) {
  return <ExpertFormApiContext value={api}>{children}</ExpertFormApiContext>;
}

export function useExpertFormApi(): ExpertFormApi {
  const api = useContext(ExpertFormApiContext);
  if (api === null) {
    throw new Error('The expert form must be rendered inside ExpertFormApiProvider.');
  }
  return api;
}
