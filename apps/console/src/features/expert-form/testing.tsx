import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

import { ExpertFormApiProvider, type ExpertFormApi } from './api-context';

type Api = ExpertFormApi;

const unexpected = () => Promise.reject(new Error('Unexpected API call in a test.'));

/** Test doubles for the expert form's API; every call a test does not set up fails loudly. */
export function fakeExpertFormApi(parts: {
  categories?: Partial<Api['categories']>;
  terms?: Partial<Api['terms']>;
  experts?: Partial<Api['experts']>;
}): Api {
  return {
    categories: { list: vi.fn<Api['categories']['list']>(unexpected), ...parts.categories },
    terms: {
      list: vi.fn<Api['terms']['list']>(unexpected),
      getOrCreate: vi.fn<Api['terms']['getOrCreate']>(unexpected),
      ...parts.terms,
    },
    experts: {
      get: vi.fn<Api['experts']['get']>(unexpected),
      create: vi.fn<Api['experts']['create']>(unexpected),
      replace: vi.fn<Api['experts']['replace']>(unexpected),
      photoUpload: vi.fn<Api['experts']['photoUpload']>(unexpected),
      match: vi.fn<Api['experts']['match']>(() => Promise.resolve({ matches: [] })),
      ...parts.experts,
    },
  };
}

/** Renders with English messages, a fresh query client (no retries) and the given API. */
export function renderWithApi(ui: ReactNode, api: Api) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <QueryClientProvider client={client}>
        <ExpertFormApiProvider api={api}>{ui}</ExpertFormApiProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}
