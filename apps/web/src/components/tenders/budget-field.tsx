'use client';

import { Label, Slider } from '@pintell/ui';
import { useLocale } from 'next-intl';

import { formatMoney } from '@/lib/format/numbers';
import { BUDGET_TOP, budgetToStops, stopsToBudget } from '@/lib/tenders/budget-scale';

export interface BudgetFieldLabels {
  min: string;
  max: string;
  /** The slider's top as a phrase ("USD 20,000,000+"): no upper bound. */
  top: string;
  /** What the filter can and cannot find: a notice without a stated budget never matches. */
  hint: string;
}

/**
 * The budget range as a two-thumb slider over rounded USD stops. The chosen
 * amounts are shown above it; an amount typed into the URL is shown as is
 * until a thumb moves.
 */
export function BudgetField({
  id,
  label,
  labels,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  labels: BudgetFieldLabels;
  min: number | undefined;
  max: number | undefined;
  onChange: (range: { budgetMin: number | undefined; budgetMax: number | undefined }) => void;
}) {
  const locale = useLocale();
  const lowText = formatMoney({ amount: min ?? 0, currency: 'USD' }, locale);
  const highText =
    max === undefined ? labels.top : formatMoney({ amount: max, currency: 'USD' }, locale);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label id={`${id}-label`}>{label}</Label>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        className="border-input bg-background flex flex-col gap-3 rounded-md border px-3 pt-2 pb-3 shadow-xs"
      >
        <p className="flex items-center justify-between gap-3 text-sm tabular-nums">
          <span>{lowText}</span>
          <span aria-hidden="true" className="text-muted-foreground">
            –
          </span>
          <span className="text-right">{highText}</span>
        </p>
        <Slider
          min={0}
          max={BUDGET_TOP}
          step={1}
          value={budgetToStops(min, max)}
          onValueChange={([low = 0, high = BUDGET_TOP]) => {
            onChange(stopsToBudget(low, high));
          }}
          thumbLabels={[labels.min, labels.max]}
          getValueText={(_stop, index) => (index === 0 ? lowText : highText)}
        />
      </div>
      <p id={`${id}-hint`} className="text-muted-foreground text-xs">
        {labels.hint}
      </p>
    </div>
  );
}
