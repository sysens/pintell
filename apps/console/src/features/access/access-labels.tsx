'use client';

import type { ConsoleModule, ConsoleUser } from '@pintell/contracts';
import { Avatar, AvatarFallback, AvatarImage, Badge } from '@pintell/ui';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { ToneBadge } from '@/components/data/tone-badge';

/** How a console user is named on screen: full name, else e-mail, else their id. */
export function displayName(user: {
  readonly id: string;
  readonly fullName: string | null;
  readonly email: string | null;
}): string {
  return user.fullName ?? user.email ?? user.id;
}

/** Section names joined as a sentence list in the interface language ("A, B and C"). */
export function useModuleNames(): (modules: readonly ConsoleModule[]) => string {
  const tModule = useTranslations('enums.consoleModule');
  const format = useFormatter();
  return useCallback(
    (modules: readonly ConsoleModule[]) =>
      format.list(
        modules.map((module) => tModule(module)),
        { type: 'conjunction' },
      ),
    [tModule, format],
  );
}

/** Sections as compact badges, or a muted note when there are none. */
export function ModuleBadges({
  modules,
  emptyLabel,
}: {
  modules: readonly ConsoleModule[];
  emptyLabel: string;
}) {
  const tModule = useTranslations('enums.consoleModule');
  if (modules.length === 0) {
    return <span className="text-muted-foreground text-xs">{emptyLabel}</span>;
  }
  return (
    <ul className="flex max-w-md flex-wrap gap-1">
      {modules.map((module) => (
        <li key={module}>
          <Badge variant="outline">{tModule(module)}</Badge>
        </li>
      ))}
    </ul>
  );
}

/** Marks the signed-in operator's own row. */
export function YouBadge() {
  const t = useTranslations('consoleAccess.users');
  return <ToneBadge tone="info">{t('you')}</ToneBadge>;
}

/** Up to two letters for the avatar fallback: name initials, else the e-mail's first letter. */
export function initials(user: Pick<ConsoleUser, 'fullName' | 'email' | 'id'>): string {
  const words = (user.fullName ?? '').split(/\s+/).filter((word) => word !== '');
  const letters = words.length > 0 ? words.map((word) => word.charAt(0)) : [displayName(user)];
  return letters.join('').slice(0, 2).toUpperCase();
}

/** Avatar, name and e-mail of a console user; `you` marks the operator's own row. */
export function PersonCell({ user, you }: { user: ConsoleUser; you: boolean }) {
  const t = useTranslations('consoleAccess.users');
  return (
    <div className="flex min-w-52 items-center gap-2">
      <Avatar className="size-7">
        {user.imageUrl === null ? null : <AvatarImage src={user.imageUrl} alt="" />}
        <AvatarFallback>{initials(user)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col">
        <span className="flex flex-wrap items-center gap-1.5 font-semibold">
          {user.fullName ?? t('unnamed')}
          {you ? <YouBadge /> : null}
        </span>
        {user.email === null ? null : (
          <span className="text-muted-foreground text-xs break-all">{user.email}</span>
        )}
      </div>
    </div>
  );
}
