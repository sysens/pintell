import type { OpportunityKind } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

/**
 * Marks an opportunity that cannot be answered yet: announced (`upcoming`) or
 * expected from a project pipeline (`potential`). It takes the place of the
 * stage mark, since a forecast has no bidding stage of its own; its square is
 * dashed, as the opening is not fixed yet.
 */
export function ForecastMark({
  kind,
  className,
}: {
  kind: Exclude<OpportunityKind, 'current'>;
  className?: string;
}) {
  const t = useTranslations('webTenders.forecast');
  const enums = useTranslations('enums');
  return (
    <span
      className={cn('label-mono text-heading inline-flex items-center gap-2', className)}
      title={enums(`opportunityKind.${kind}`)}
    >
      <span aria-hidden="true" className="border-foreground size-2 shrink-0 border border-dashed" />
      {t('badge', { kind: enums(`opportunityKindShort.${kind}`) })}
    </span>
  );
}
