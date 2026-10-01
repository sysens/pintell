import { getServerEnv } from '@/server-env';

/**
 * Liveness for the orchestrator and the deploy readback. Outside the Clerk proxy (see the
 * matcher in `src/proxy.ts`), so it answers without a session, and never cached.
 */
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return Response.json(
    { status: 'ok', release: getServerEnv().release },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
