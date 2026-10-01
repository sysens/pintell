'use client';

import { EXPERT_SORTS, type ExpertSort } from '@pintell/contracts';
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@pintell/ui';
import { SlidersHorizontalIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { useFormat } from '@/lib/format/use-format';

export function SortSelect({
  value,
  onChange,
}: {
  value: ExpertSort;
  onChange: (sort: ExpertSort) => void;
}) {
  const t = useTranslations('consoleExperts');
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {t('directory.sort')}
      </Label>
      <Select
        value={value}
        onValueChange={(next) => {
          const sort = EXPERT_SORTS.find((item) => item === next);
          if (sort !== undefined) {
            onChange(sort);
          }
        }}
      >
        <SelectTrigger id={id} size="sm" className="min-w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {EXPERT_SORTS.map((sort) => (
            <SelectItem key={sort} value={sort}>
              {t(`sort.${sort}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Shows or hides the filter panel; the badge counts the values applied in it. */
export function FiltersToggle({
  open,
  controls,
  activeCount,
  onToggle,
}: {
  open: boolean;
  controls: string;
  activeCount: number;
  onToggle: () => void;
}) {
  const t = useTranslations('consoleExperts.directory');
  const format = useFormat();
  return (
    <Button
      variant="outline"
      size="sm"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
    >
      <SlidersHorizontalIcon aria-hidden="true" />
      {open ? t('hideFilters') : t('showFilters')}
      {activeCount === 0 ? null : (
        <>
          <span
            aria-hidden="true"
            className="bg-primary text-primary-foreground rounded-md px-1.5 text-xs leading-5 tabular-nums"
          >
            {format.number(activeCount)}
          </span>
          <span className="sr-only">{t('activeFilters', { count: activeCount })}</span>
        </>
      )}
    </Button>
  );
}
