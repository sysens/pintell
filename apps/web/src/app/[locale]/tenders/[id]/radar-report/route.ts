import { ensureError } from '@pintell/contracts';

import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { failedReport, radarReportResponse } from '@/lib/tenders/radar-report-response';

export const dynamic = 'force-dynamic';

/**
 * The tender's risk radar as an Excel workbook (docs/RADAR.md), members only:
 * the radar is read from the API with the member's token, under its access
 * rules and rate limit; anyone else is sent to sign in or onboarding first.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/[locale]/tenders/[id]/radar-report'>,
): Promise<Response> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const { api } = await requireMember(routes.tenderById(id), locale);
  try {
    const [tender, radar] = await Promise.all([api.tenders.get(id), api.tenders.radar(id)]);
    return await radarReportResponse(api, locale, radar, {
      kind: 'notice',
      id: tender.id,
      title: tender.title,
      country: tender.countries[0] ?? null,
      projectId: radar.state === 'ready' ? radar.projectId : null,
      pagePath: routes.tender(tender.id, tender.title),
    });
  } catch (error) {
    return failedReport(ensureError(error));
  }
}
