import { Badge, cn } from '@pintell/ui';
import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface PlanCardProps {
  name: string;
  price: string;
  audience: string;
  features: readonly string[];
  featuresLabel: string;
  action: ReactNode;
  /** Label of the highlight ribbon; the card is drawn raised when set. */
  recommended?: string;
}

/** One plan: name, price, who it is for, how to start, then what it includes. */
export function PlanCard({
  name,
  price,
  audience,
  features,
  featuresLabel,
  action,
  recommended,
}: PlanCardProps) {
  return (
    <article
      className={cn(
        'bg-card flex flex-col gap-6 rounded-xl border p-6 sm:p-8',
        recommended === undefined ? 'shadow-xs' : 'border-foreground shadow-card',
      )}
    >
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xl">{name}</h3>
          {recommended === undefined ? null : (
            <Badge variant="primary-light" size="lg" radius="full">
              {recommended}
            </Badge>
          )}
        </div>
        <p className="text-heading font-display text-[1.75rem] leading-tight font-bold tracking-[-0.02em]">
          {price}
        </p>
        <p className="text-muted-foreground text-sm leading-relaxed">{audience}</p>
      </header>
      {action}
      <div className="flex flex-1 flex-col gap-3 border-t pt-6">
        <p className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
          {featuresLabel}
        </p>
        <ul className="flex flex-col gap-3 text-sm">
          {features.map((feature) => (
            <li key={feature} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="bg-muted text-foreground mt-px flex size-5 shrink-0 items-center justify-center rounded-full border"
              >
                <CheckIcon className="size-3.5" strokeWidth={2.5} />
              </span>
              <span className="leading-snug">{feature}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
