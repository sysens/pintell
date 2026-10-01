import type { OpportunityKind } from '@pintell/contracts';
import { Badge, type BadgeProps } from '@pintell/ui';
import { TelescopeIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Marks an opportunity that cannot be answered yet: announced (`upcoming`) or
 * expected from a project pipeline (`potential`). It takes the place of the
 * stage badge, since a forecast has no bidding stage of its own.
 */
export function ForecastBadge({
  kind,
  size = 'lg',
}: {
  kind: Exclude<OpportunityKind, 'current'>;
  size?: BadgeProps['size'];
}) {
  const t = useTranslations('webTenders.forecast');
  const enums = useTranslations('enums');
  return (
    <Badge
      variant="outline"
      size={size}
      radius="full"
      className="text-foreground border-dashed"
      title={enums(`opportunityKind.${kind}`)}
    >
      <TelescopeIcon aria-hidden="true" />
      {t('badge', { kind: enums(`opportunityKindShort.${kind}`) })}
    </Badge>
  );
}
