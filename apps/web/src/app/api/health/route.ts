import { releaseName } from '@/env/release';

// Answered outside the proxy (no Clerk, no i18n) so the orchestrator's check
// depends on nothing but this process.
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return Response.json(
    { status: 'ok', release: releaseName() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
