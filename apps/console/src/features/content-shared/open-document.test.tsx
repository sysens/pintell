import type { DocumentFile } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OpenDocumentButton } from './open-document';

const mocks = vi.hoisted(() => ({
  fileUrl: vi.fn<(documentId: string) => Promise<DocumentFile>>(),
  failed: vi.fn<(error: Error) => void>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ documents: { fileUrl: mocks.fileUrl } }),
}));

vi.mock('@/components/feedback/use-feedback', () => ({
  useFeedback: () => ({ failed: mocks.failed, jobQueued: vi.fn(), succeeded: vi.fn() }),
}));

const FILE: DocumentFile = {
  url: 'https://storage.example.org/documents/doc_42?X-Amz-Signature=abc',
  expiresAt: '2026-09-24T10:15:00Z',
  filename: 'Terms of Reference.pdf',
  contentType: 'application/pdf',
};

/** A promise the test settles, so the pending state can be observed. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((onResolve) => {
    resolve = onResolve;
  });
  return {
    promise,
    resolve: (value: T) => {
      resolve(value);
    },
  };
}

function renderButton() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={getMessages('en')}>
        <OpenDocumentButton documentId="doc_42" name="Terms of Reference.pdf" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe('OpenDocumentButton', () => {
  const open = vi.fn<typeof window.open>(() => null);

  beforeEach(() => {
    vi.spyOn(window, 'open').mockImplementation(open);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    mocks.fileUrl.mockReset();
    mocks.failed.mockReset();
    open.mockClear();
  });

  it('asks for a presigned URL on click and opens it in a new tab without an opener', async () => {
    const pending = deferred<DocumentFile>();
    mocks.fileUrl.mockReturnValue(pending.promise);
    renderButton();

    fireEvent.click(screen.getByRole('button', { name: 'Open Terms of Reference.pdf' }));

    const busy = await screen.findByRole('button', { name: 'Opening… Terms of Reference.pdf' });
    expect(busy).toHaveProperty('disabled', true);
    await waitFor(() => {
      expect(mocks.fileUrl).toHaveBeenCalledWith('doc_42');
    });
    expect(open).not.toHaveBeenCalled();

    pending.resolve(FILE);

    await waitFor(() => {
      expect(open).toHaveBeenCalledWith(FILE.url, '_blank', 'noopener');
    });
    expect(
      await screen.findByRole('button', { name: 'Open Terms of Reference.pdf' }),
    ).toHaveProperty('disabled', false);
  });

  it('reports a refused URL and opens nothing', async () => {
    const refusal = new Error('forbidden');
    mocks.fileUrl.mockRejectedValue(refusal);
    renderButton();

    fireEvent.click(screen.getByRole('button', { name: 'Open Terms of Reference.pdf' }));

    await waitFor(() => {
      expect(mocks.failed).toHaveBeenCalled();
    });
    expect(mocks.failed.mock.calls[0]?.[0]).toBe(refusal);
    expect(open).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('button', { name: 'Open Terms of Reference.pdf' }),
    ).toHaveProperty('disabled', false);
  });
});
