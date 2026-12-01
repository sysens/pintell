import type { RadarSeverity } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';

/** The level is written out beside it; the square only repeats it, as every status on the site. */
const MARKER: Readonly<Record<RadarSeverity, string>> = {
  high: 'bg-destructive',
  medium: 'bg-warning',
  low: 'bg-muted-foreground',
  info: 'border-muted-foreground border',
};

/**
 * A tender's risk radar level in a list row, linking to its "Risk signals"
 * block. Context (`info`) is not a level a list should draw attention to,
 * so it shows nothing; the page still lists it.
 */
export function RadarMark({
  level,
  href,
  className,
}: {
  level: RadarSeverity | null | undefined;
  /** The tender page; the mark opens it at its risk block. */
  href: string;
  className?: string;
}) {
  const t = useTranslations('webTenders.row');
  const enums = useTranslations('enums.radarSeverity');
  if (level === null || level === undefined || level === 'info') {
    return null;
  }
  return (
    <Link
      href={`${href}#radar`}
      className={cn(
        'label-mono text-heading focus-visible:ring-ring inline-flex items-center gap-2 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-2 shrink-0', MARKER[level])} />
      {t('radar', { level: enums(level) })}
    </Link>
  );
}
