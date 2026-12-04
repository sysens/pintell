import 'server-only';

import { type ApiClient, isApiRequestError } from '@pintell/api-client';
import { MAX_PAGE_SIZE, type TenderRadarResponse } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';

import { clientEnv } from '@/env/client';
import { withLocale } from '@/i18n/locale-path';
import { workbookBytes, XLSX_TYPE } from '@/lib/export/workbook';

import { type RadarReportSubject, radarSheets } from './radar-report';
import { radarReportTexts } from './radar-report-texts';

/** Pages of the project's awards read for the report (50 each): the newest 200. */
const AWARD_PAGES = 4;

/** The project's newest awards with their bidders, and how many it has. */
async function projectAwards(api: ApiClient, projectId: string) {
  const first = await api.awards.list({ projectId, pageSize: MAX_PAGE_SIZE });
  const pages = Math.min(Math.ceil(first.total / MAX_PAGE_SIZE), AWARD_PAGES);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
      api.awards.list({ projectId, pageSize: MAX_PAGE_SIZE, page: index + 2 }),
    ),
  );
  return { items: [first, ...rest].flatMap((page) => page.items), total: first.total };
}

/** An API refusal as the download's own status (a 4xx passes through); anything else is rethrown, a 500. */
export function failedReport(error: Error): Response {
  if (isApiRequestError(error) && error.status >= 400 && error.status < 500) {
    return new Response(null, { status: error.status, headers: { 'Cache-Control': 'no-store' } });
  }
  throw error;
}

/**
 * A ready radar as an Excel download, in the reader's language, with the
 * project's awards bidder by bidder. Member data: never stored by a cache.
 * A radar that is pending or does not cover the notice has no report (404).
 */
export async function radarReportResponse(
  api: ApiClient,
  locale: Locale,
  radar: TenderRadarResponse,
  subject: Omit<RadarReportSubject, 'pageUrl'> & { readonly pagePath: string },
): Promise<Response> {
  if (radar.state !== 'ready') {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const today = new Date().toISOString().slice(0, 10);
  const [awards, texts] = await Promise.all([
    subject.projectId === null ? null : projectAwards(api, subject.projectId),
    radarReportTexts(locale, radar, subject.kind, today),
  ]);
  const { pagePath, ...rest } = subject;
  const pageUrl = new URL(withLocale(pagePath, locale), clientEnv.NEXT_PUBLIC_SITE_URL).toString();
  const bytes = workbookBytes(radarSheets({ subject: { ...rest, pageUrl }, radar, awards }, texts));
  const name = `pintell-radar-${subject.id.replace(/[^A-Za-z0-9._-]/g, '_')}-${today}.xlsx`;
  return new Response(bytes, {
    headers: {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
