import type { TenderStage } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

/** The stage is named in text; the square's colour only repeats it. */
const MARKER: Readonly<Record<TenderStage, string>> = {
  open: 'bg-success',
  closed: 'bg-muted-foreground/50',
  awarded: 'bg-electric',
  information: 'bg-info',
};

/** A tender's stage as the site marks a status: a small coloured square and the word in mono capitals. */
export function StageMark({ stage, className }: { stage: TenderStage; className?: string }) {
  const t = useTranslations('enums.stage');
  return (
    <span className={cn('label-mono text-heading inline-flex items-center gap-2', className)}>
      <span aria-hidden="true" className={cn('size-2 shrink-0', MARKER[stage])} />
      {t(stage)}
    </span>
  );
}
