'use client';

import type { ApiClient } from '@pintell/api-client';
import type { UploadTicket } from '@pintell/contracts';
import { createContext, useContext, type ReactNode } from 'react';

type ConsoleApi = ApiClient['console'];

/**
 * The calls the notice form makes. The route views hand in the signed-in client and the
 * browser upload; tests hand in fakes, so no module has to be mocked.
 */
export interface NoticeFormApi {
  notices: Pick<
    ConsoleApi['notices'],
    'duplicates' | 'manual' | 'create' | 'update' | 'upload' | 'completeUpload' | 'removeDocument'
  >;
  /** Sends a file to storage with the ticket's method, URL and signed headers. */
  putFile: (ticket: UploadTicket, file: File) => Promise<void>;
}

const NoticeFormApiContext = createContext<NoticeFormApi | null>(null);

export function NoticeFormApiProvider({
  api,
  children,
}: {
  api: NoticeFormApi;
  children: ReactNode;
}) {
  return <NoticeFormApiContext value={api}>{children}</NoticeFormApiContext>;
}

export function useNoticeFormApi(): NoticeFormApi {
  const api = useContext(NoticeFormApiContext);
  if (api === null) {
    throw new Error('The notice form must be rendered inside NoticeFormApiProvider.');
  }
  return api;
}
