import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AccessUnavailable } from '@/components/shell/access-unavailable';
import { AuthFrame } from '@/components/shell/auth-frame';
import { ConsoleShell } from '@/components/shell/console-shell';
import { isSidebarCollapsed, SIDEBAR_COOKIE } from '@/components/shell/sidebar-state';
import { decideShellAccess } from '@/lib/access/access';
import { loadConsoleAccess } from '@/lib/access/server';

/**
 * Every console screen renders inside this layout, which reads the operator's permissions
 * from the API first. Signed-in users holding no module go to the no-access page; each
 * page then checks its own module with `requireModule`.
 */
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const [result, cookieStore] = await Promise.all([loadConsoleAccess(), cookies()]);
  if (!result.ok) {
    return (
      <AuthFrame>
        <AccessUnavailable error={result.error} />
      </AuthFrame>
    );
  }
  const decision = decideShellAccess(result.access);
  if (decision.kind === 'redirect') {
    redirect(decision.to);
  }
  return (
    <ConsoleShell
      access={result.access}
      sidebarCollapsed={isSidebarCollapsed(cookieStore.get(SIDEBAR_COOKIE)?.value)}
    >
      {children}
    </ConsoleShell>
  );
}
