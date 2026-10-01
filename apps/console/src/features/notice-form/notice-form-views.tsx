'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

import { noticeInspectorHref } from '@/features/content-shared/links';
import { putPhoto } from '@/features/expert-form/photo-upload';
import { useApi } from '@/lib/api/use-api';

import { NoticeFormApiProvider, type NoticeFormApi } from './api-context';
import { NoticeCreateFlow, NoticeEditFlow } from './notice-flows';

/** The signed-in console client narrowed to the form's calls, and the browser upload. */
function useNoticeFormClient(): NoticeFormApi {
  const api = useApi();
  return useMemo(
    () => ({
      notices: api.console.notices,
      putFile: (ticket, file) => putPhoto({ url: ticket.uploadUrl, headers: ticket.headers, file }),
    }),
    [api],
  );
}

/** `/notices/new`: a blank tender form; saving opens the new notice. */
export function NoticeCreateView() {
  const api = useNoticeFormClient();
  const router = useRouter();
  return (
    <NoticeFormApiProvider api={api}>
      <NoticeCreateFlow
        onSaved={(notice) => {
          router.push(noticeInspectorHref(notice.id));
        }}
        onLeave={() => {
          router.push('/notices');
        }}
      />
    </NoticeFormApiProvider>
  );
}

/** `/notices/[id]/edit`: a manual notice in the form; leaving returns to the notice. */
export function NoticeEditView({ id }: { id: string }) {
  const api = useNoticeFormClient();
  const router = useRouter();
  return (
    <NoticeFormApiProvider api={api}>
      <NoticeEditFlow
        id={id}
        onSaved={(notice) => {
          router.push(noticeInspectorHref(notice.id));
        }}
        onLeave={() => {
          router.push(noticeInspectorHref(id));
        }}
      />
    </NoticeFormApiProvider>
  );
}
