import { SignOutButton } from '@clerk/nextjs';
import { consoleModuleSchema } from '@pintell/contracts';
import { Button, IconTile } from '@pintell/ui';
import { ChevronRightIcon, LockKeyholeIcon, RotateCwIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { AccessUnavailable } from '@/components/shell/access-unavailable';
import { AuthFrame } from '@/components/shell/auth-frame';
import { loadConsoleAccess } from '@/lib/access/server';
import { visibleNav } from '@/lib/nav/filter';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleLayout.noAccess');
  return { title: t('title') };
}

/**
 * Where a signed-in operator lands without a console role (L-43), or after opening a
 * screen their roles do not include (`?module=`). Lists what they can open instead.
 */
export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [query, result, t] = await Promise.all([
    searchParams,
    loadConsoleAccess(),
    getTranslations(),
  ]);
  if (!result.ok) {
    return (
      <AuthFrame>
        <AccessUnavailable error={result.error} />
      </AuthFrame>
    );
  }
  const requested = consoleModuleSchema.safeParse(query.module);
  const sections = visibleNav(result.access);
  const entries = sections.flatMap((section) => section.entries);
  const name = result.access.fullName ?? result.access.email;
  const reason = requested.success
    ? t('consoleLayout.noAccess.moduleDenied', {
        module: t(`enums.consoleModule.${requested.data}`),
      })
    : sections.length === 0
      ? t('consoleLayout.noAccess.noSections')
      : null;

  return (
    <AuthFrame>
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex flex-col gap-4">
          <IconTile variant="frame" size="lg">
            <LockKeyholeIcon aria-hidden="true" />
          </IconTile>
          <div className="flex flex-col gap-2">
            <h1 className="text-heading text-2xl leading-tight font-semibold tracking-[-0.025em]">
              {t('consoleLayout.noAccess.title')}
            </h1>
            {reason === null ? null : <p className="text-muted-foreground text-sm">{reason}</p>}
          </div>
        </div>
        {entries.length === 0 ? null : (
          <nav aria-labelledby="available-sections" className="flex flex-col gap-2">
            <h2
              id="available-sections"
              className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase"
            >
              {t('consoleLayout.noAccess.available')}
            </h2>
            <ul className="bg-card divide-y overflow-hidden rounded-lg border">
              {entries.map((entry) => {
                const Icon = entry.icon;
                return (
                  <li key={entry.href}>
                    <Link
                      href={entry.href}
                      className="hover:bg-muted/60 focus-visible:ring-ring group flex items-center gap-3 px-4 py-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset"
                    >
                      <Icon aria-hidden="true" className="text-muted-foreground size-4" />
                      <span className="flex-1">{t(`consoleLayout.nav.${entry.label}`)}</span>
                      <ChevronRightIcon
                        aria-hidden="true"
                        className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/">
              <RotateCwIcon aria-hidden="true" />
              {t('consoleLayout.noAccess.reload')}
            </Link>
          </Button>
          <SignOutButton>
            <Button variant="ghost">{t('common.action.signOut')}</Button>
          </SignOutButton>
        </div>
        {name === null ? null : (
          <p className="text-muted-foreground border-t pt-4 text-xs">
            {t('consoleLayout.noAccess.signedInAs', { name })}
          </p>
        )}
      </div>
    </AuthFrame>
  );
}
