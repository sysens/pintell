'use client';

import type { ConsoleRequirement } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { FilterIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { Formatters } from '@/lib/format/use-format';

import { ReviewStatusBadge } from '../shared/requirement-badges';

/** An icon button that narrows the list to one notice or document. */
export function NarrowButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="size-6"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <FilterIcon aria-hidden="true" className="size-3.5" />
    </Button>
  );
}

/** The key as the vocabulary names it, the key itself, and whether it is optional. */
export function RequirementKeyCell({ row, label }: { row: ConsoleRequirement; label: string }) {
  const t = useTranslations('consoleReview.requirements');
  const tGroup = useTranslations('enums.requirementGroup');
  return (
    <div className="flex max-w-60 min-w-44 flex-col gap-0.5">
      <span className="text-sm font-semibold">{label}</span>
      <span className="text-muted-foreground font-mono text-xs break-all">{row.key}</span>
      <span className="text-muted-foreground text-xs">
        {tGroup(row.group)}
        {row.isMandatory ? null : ` · ${t('optional')}`}
      </span>
    </div>
  );
}

/** The review status with who decided, when, and the note they left. */
export function ReviewCell({ row, format }: { row: ConsoleRequirement; format: Formatters }) {
  const t = useTranslations('consoleReview.requirements');
  return (
    <div className="flex max-w-56 min-w-36 flex-col items-start gap-1">
      <ReviewStatusBadge status={row.reviewStatus} />
      {row.reviewedAt === null ? null : (
        <span className="text-muted-foreground text-xs">
          {t('reviewedBy', {
            name: row.reviewedBy?.name ?? t('operator'),
            date: format.dateTime(row.reviewedAt),
          })}
        </span>
      )}
      {row.reviewNote === null ? null : (
        <p className="line-clamp-3 text-xs break-words" title={row.reviewNote}>
          {row.reviewNote}
        </p>
      )}
    </div>
  );
}
