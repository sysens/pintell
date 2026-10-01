import {
  API_ROUTES,
  consoleSummaryDetailSchema,
  consoleSummaryListResponseSchema,
  type ConsoleSummaryDetail,
  type consoleSummaryListQuerySchema,
  type ConsoleSummaryListResponse,
  type reviewSummaryBodySchema,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../../transport.js';
import type { BodyOf, QueryOf } from '../../types.js';

export type ConsoleSummaryListParams = QueryOf<typeof consoleSummaryListQuerySchema>;
export type ReviewSummaryInput = BodyOf<typeof reviewSummaryBodySchema>;

const routes = API_ROUTES.console.summaries;

/** The review queue of notice scope summaries and the rows read beside them. */
export function consoleSummariesApi(t: Transport) {
  return {
    summaries: {
      list: (
        query: ConsoleSummaryListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleSummaryListResponse> =>
        t.json(
          { method: 'GET', path: routes.list, query, signal: options?.signal },
          consoleSummaryListResponseSchema,
        ),
      get: (noticeId: string, options?: CallOptions): Promise<ConsoleSummaryDetail> =>
        t.json(
          { method: 'GET', path: routes.detail(noticeId), signal: options?.signal },
          consoleSummaryDetailSchema,
        ),
      /** Approve (optionally with corrections) or reject; answers the reading as stored. */
      review: (
        noticeId: string,
        body: ReviewSummaryInput,
        options?: CallOptions,
      ): Promise<ConsoleSummaryDetail> =>
        t.json(
          { method: 'POST', path: routes.review(noticeId), body, signal: options?.signal },
          consoleSummaryDetailSchema,
        ),
    },
  };
}

export type ConsoleSummariesApi = ReturnType<typeof consoleSummariesApi>;
