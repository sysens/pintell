'use client';

import type { ConsoleNoticeDetail } from '@pintell/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

/**
 * Re-runs the sanitiser over a notice's raw body. The answer carries the new size, not the
 * new body: the cached detail takes the size at once and is refetched for the body.
 */
export function useResanitize(noticeId: string) {
  const t = useTranslations('consolePipeline.notices.resanitize');
  const api = useApi();
  const format = useFormat();
  const queryClient = useQueryClient();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: () => api.console.notices.resanitize(noticeId),
    onSuccess: (result) => {
      const key = queryKeys.notices.detail(noticeId);
      queryClient.setQueryData<ConsoleNoticeDetail>(key, (current) =>
        current === undefined ? current : { ...current, sanitizedChars: result.charsAfter },
      );
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notices.lists });
      void queryClient.invalidateQueries({ queryKey: queryKeys.explorer.notice(noticeId) });
      succeeded(
        result.changed
          ? t('changed', {
              before: format.number(result.charsBefore),
              after: format.number(result.charsAfter),
            })
          : t('unchanged', { chars: format.number(result.charsAfter) }),
      );
    },
    onError: failed,
  });
}
