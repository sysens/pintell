'use client';

import { UserButton } from '@clerk/nextjs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@pintell/ui';
import { ShieldCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ToneBadge } from '@/components/data/tone-badge';
import type { AppEnvironment } from '@/env';
import type { NavAccess } from '@/lib/nav/filter';

import { EnvironmentBadge } from './environment-badge';
import { LocaleSwitcher } from './locale-switcher';
import { MobileNav } from './mobile-nav';
import { SectionJump } from './section-jump';
import { ShellBreadcrumb } from './shell-breadcrumb';
import { ThemeSwitcher } from './theme-switcher';

/**
 * The white bar over every screen: menu (narrow screens), where the operator is, quick
 * navigation, the deployment and the operator's standing, then language, theme and account.
 */
export function TopBar({
  access,
  environment,
}: {
  access: NavAccess;
  environment: AppEnvironment;
}) {
  const t = useTranslations('consoleLayout');

  return (
    <header className="bg-card sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 sm:px-6">
      <MobileNav access={access} />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <ShellBreadcrumb access={access} />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <SectionJump access={access} />
        <EnvironmentBadge environment={environment} />
        {access.isSuperAdmin ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="focus-visible:ring-ring hidden rounded-md outline-none focus-visible:ring-2 md:inline-flex"
              >
                <ToneBadge tone="info" icon={<ShieldCheckIcon aria-hidden="true" />}>
                  {t('shell.superAdmin')}
                </ToneBadge>
              </span>
            </TooltipTrigger>
            <TooltipContent>{t('shell.superAdminHint')}</TooltipContent>
          </Tooltip>
        ) : null}
        <span aria-hidden="true" className="bg-border mx-1 hidden h-6 w-px sm:block" />
        <div className="hidden items-center gap-1.5 sm:flex">
          <LocaleSwitcher />
          <ThemeSwitcher />
        </div>
        <UserButton appearance={{ elements: { avatarBox: 'size-8' } }} />
      </div>
    </header>
  );
}
