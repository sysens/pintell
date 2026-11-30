import { cn } from '@pintell/ui';
import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

/** A link that leaves Pintell: new tab, no referrer or opener, announced to screen readers. */
export function ExternalLink({
  href,
  children,
  className,
  icon = true,
  title,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  icon?: boolean;
  /** A hover hint, for a link that shows only its icon. */
  title?: string;
}) {
  const t = useTranslations('common.a11y');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      className={cn(
        'text-foreground focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm font-semibold outline-none hover:underline focus-visible:ring-2',
        className,
      )}
    >
      {children}
      {icon ? <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      <span className="sr-only"> {t('newTab')}</span>
    </a>
  );
}

/** The host of a URL for "Open on {host}" labels; null when it cannot be parsed. */
export function hostOf(url: string): string | null {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return null;
  }
}
