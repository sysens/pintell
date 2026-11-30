'use client';

import {
  Button,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@pintell/ui';
import { CornerDownLeftIcon, SearchIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { visibleNav, type NavAccess } from '@/lib/nav/filter';

const kbd =
  'bg-muted text-muted-foreground inline-flex h-5 items-center rounded-sm border px-1 font-sans text-[0.6875rem] font-medium';

/** Ctrl+K on Windows and Linux, Cmd+K on macOS; Shift or Alt means something else. */
function isJumpShortcut(event: KeyboardEvent): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'k'
  );
}

/**
 * Quick navigation: a palette of the sections this operator can open, opened from the top
 * bar or with Ctrl/Cmd+K. It only moves between screens; it never acts on data.
 */
export function SectionJump({ access }: { access: NavAccess }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const sections = visibleNav(access);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isJumpShortcut(event)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={t('consoleLayout.shell.jump')}
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => {
          setOpen(true);
        }}
        // The full field only from xl: below it the top bar has the breadcrumb, the badges,
        // the language, the theme and the account to fit as well (and from lg the sidebar
        // takes its share of the width), so the field shrinks to its icon.
        className="text-muted-foreground w-8 px-0 font-normal shadow-none xl:w-60 xl:justify-start xl:px-2.5"
      >
        <SearchIcon aria-hidden="true" />
        <span className="hidden truncate xl:inline">{t('consoleLayout.shell.jump')}</span>
        <span aria-hidden="true" className="ms-auto hidden items-center gap-0.5 xl:inline-flex">
          <kbd className={kbd}>Ctrl</kbd>
          <kbd className={kbd}>K</kbd>
        </span>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t('consoleLayout.shell.jump')}
        description={t('consoleLayout.shell.jumpPlaceholder')}
        closeLabel={t('common.action.close')}
        className="top-[20%] translate-y-0 sm:max-w-lg"
      >
        <CommandInput placeholder={t('consoleLayout.shell.jumpPlaceholder')} />
        <CommandList className="max-h-[min(24rem,60dvh)]">
          <CommandEmpty>{t('consoleLayout.shell.jumpEmpty')}</CommandEmpty>
          {sections.map((section) => (
            <CommandGroup
              key={section.group}
              heading={t(`consoleLayout.navGroup.${section.group}`)}
            >
              {section.entries.map((entry) => {
                const Icon = entry.icon;
                const label = t(`consoleLayout.nav.${entry.label}`);
                return (
                  <CommandItem
                    key={entry.href}
                    value={`${label} ${entry.href}`}
                    onSelect={() => {
                      setOpen(false);
                      router.push(entry.href);
                    }}
                    className="group/item"
                  >
                    <Icon aria-hidden="true" className="text-muted-foreground" />
                    <span className="truncate">{label}</span>
                    <CornerDownLeftIcon
                      aria-hidden="true"
                      className="text-muted-foreground ms-auto hidden group-data-[selected=true]/item:block"
                    />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
