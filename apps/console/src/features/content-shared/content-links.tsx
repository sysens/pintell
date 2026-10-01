'use client';

import type { ConsoleModule } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { ExternalLinkIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, type ReactNode } from 'react';

import { useConsoleAccess } from '@/lib/access/context';
import { canOpenModule } from '@/lib/nav/filter';

import { noticeTarget } from './links';

/** Whether this operator may open a module's screens; links into other modules follow it. */
export function useCanOpen(): (module: ConsoleModule) => boolean {
  const access = useConsoleAccess();
  return useCallback((module: ConsoleModule) => canOpenModule(access, module), [access]);
}

const LINK = 'text-foreground underline-offset-4 hover:underline';

/**
 * A notice id (or a label for it) linked to the notice inspector or the explorer,
 * whichever the operator may open; plain text when neither.
 */
export function NoticeLink({
  noticeId,
  label,
  className,
}: {
  noticeId: string;
  /** Shown instead of the id, e.g. the notice title. */
  label?: ReactNode;
  className?: string;
}) {
  const canOpen = useCanOpen();
  const href = noticeTarget(noticeId, canOpen);
  const classes = cn(label === undefined && 'font-mono text-xs', className);
  const content = label ?? noticeId;
  if (href === null) {
    return <span className={classes}>{content}</span>;
  }
  return (
    <Link href={href} className={cn(LINK, classes)}>
      {content}
    </Link>
  );
}

/** A link into another module's screen, or its text alone when the operator lacks it. */
export function ModuleLink({
  module,
  href,
  children,
  className,
  label,
}: {
  module: ConsoleModule;
  href: string;
  children: ReactNode;
  className?: string;
  /** The link's accessible name when its text alone (a bare count) says too little. */
  label?: string;
}) {
  const canOpen = useCanOpen();
  if (!canOpen(module)) {
    return <span className={className}>{children}</span>;
  }
  return (
    <Link href={href} aria-label={label} className={cn(LINK, className)}>
      {children}
    </Link>
  );
}

/** An upstream page, opened in a new tab without handing it this window. */
export function ExternalLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations('consolePipeline.shared');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(LINK, 'inline-flex items-center gap-1 break-all', className)}
    >
      {children}
      <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{t('newTab')}</span>
    </a>
  );
}
