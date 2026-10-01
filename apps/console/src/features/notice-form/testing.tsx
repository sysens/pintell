import type { ConsoleNotice, ManualNoticeSaved } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

import { NoticeFormApiProvider, type NoticeFormApi } from './api-context';

type Notices = NoticeFormApi['notices'];

const unexpected = () => Promise.reject(new Error('Unexpected API call in a test.'));

/** Test doubles for the notice form's API; every call a test does not set up fails loudly. */
export function fakeNoticeFormApi(parts: {
  notices?: Partial<Notices>;
  putFile?: NoticeFormApi['putFile'];
}): NoticeFormApi {
  return {
    notices: {
      duplicates: vi.fn<Notices['duplicates']>(() =>
        Promise.resolve({ candidateId: null, matches: [] }),
      ),
      manual: vi.fn<Notices['manual']>(unexpected),
      create: vi.fn<Notices['create']>(unexpected),
      update: vi.fn<Notices['update']>(unexpected),
      upload: vi.fn<Notices['upload']>(unexpected),
      completeUpload: vi.fn<Notices['completeUpload']>(unexpected),
      removeDocument: vi.fn<Notices['removeDocument']>(unexpected),
      ...parts.notices,
    },
    putFile: parts.putFile ?? vi.fn<NoticeFormApi['putFile']>(unexpected),
  };
}

const STAMP = '2026-09-01T00:00:00.000Z';

/** A notice as the console lists it. */
export function consoleNoticeFixture(overrides: Partial<ConsoleNotice> = {}): ConsoleNotice {
  return {
    id: 'MAN-7Q2K9D4XWE',
    source: 'other',
    funderName: null,
    provenance: 'manual',
    noticeType: 'Request for Expression of Interest',
    noticeStatus: null,
    stage: 'open',
    countries: ['Uzbekistan'],
    projectId: null,
    referenceNo: null,
    title: 'Road rehabilitation in Fergana',
    publishedOn: null,
    deadlineDate: null,
    procurementMethodCode: null,
    category: 'unknown',
    sanitizedChars: 0,
    rawChars: 0,
    lastSyncedAt: STAMP,
    updatedAt: STAMP,
    sourceUrl: null,
    ...overrides,
  };
}

/** What a save answers: the notice in full, and the follow-up work. */
export function savedNoticeFixture(
  notice: ConsoleNotice,
  failedFollowUps: string[] = [],
): ManualNoticeSaved {
  return {
    notice: {
      ...notice,
      projectName: null,
      noticeLanguage: null,
      deadlineTime: null,
      procurementGroup: null,
      procurementMethodName: null,
      subcategory: null,
      audience: null,
      classification: { source: null, confidence: null, rationale: null, updatedAt: null },
      contact: {
        name: null,
        organization: null,
        email: null,
        phone: null,
        address: null,
        country: null,
        webUrl: null,
      },
      contentHash: 'hash',
      createdAt: STAMP,
      createdBy: { id: 'user_1', name: 'Ann Lee' },
      bodySanitized: '',
      bodyRaw: '',
    },
    followUps: { queued: ['classify'], failed: failedFollowUps },
  };
}

/** Renders with English messages, a fresh query client (no retries) and the given API. */
export function renderWithNoticeApi(ui: ReactNode, api: NoticeFormApi) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <QueryClientProvider client={client}>
        <NoticeFormApiProvider api={api}>{ui}</NoticeFormApiProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}
