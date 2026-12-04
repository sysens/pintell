import { ensureError } from '@pintell/contracts';

import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';
import { failedReport, radarReportResponse } from '@/lib/tenders/radar-report-response';

export const dynamic = 'force-dynamic';

/** The project's risk radar (the buyer's record and the project's health) as an Excel workbook, members only. */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/[locale]/projects/[id]/radar-report'>,
): Promise<Response> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const { api } = await requireMember(routes.project(id), locale);
  try {
    const [project, radar] = await Promise.all([api.projects.get(id), api.projects.radar(id)]);
    const detail = project.state === 'ready' ? project.project : null;
    return await radarReportResponse(api, locale, radar, {
      kind: 'project',
      id,
      title: detail?.name ?? null,
      country: detail?.country ?? null,
      projectId: id,
      pagePath: routes.project(id),
    });
  } catch (error) {
    return failedReport(ensureError(error));
  }
}
