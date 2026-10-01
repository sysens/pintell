import type { TenderStage } from '@pintell/contracts';
import { Badge, type BadgeProps, type BadgeVariant } from '@pintell/ui';
import { useTranslations } from 'next-intl';

const VARIANTS: Readonly<Record<TenderStage, BadgeVariant>> = {
  open: 'open',
  closed: 'closed',
  awarded: 'awarded',
  information: 'info-light',
};

/** ReUI light status badge with a leading dot: green open, grey closed, navy awarded, blue information. */
export function StageBadge({
  stage,
  size = 'lg',
  className,
}: {
  stage: TenderStage;
  size?: BadgeProps['size'];
  className?: string;
}) {
  const t = useTranslations('enums.stage');
  return (
    <Badge variant={VARIANTS[stage]} size={size} radius="full" className={className}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t(stage)}
    </Badge>
  );
}
