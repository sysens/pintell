'use client';

import {
  cn,
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
} from '@pintell/ui';
import { CheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

/**
 * A multi-step operator flow (dry run, then apply) on ReUI's vertical Stepper. It shows
 * progress and holds each step's controls; it does not navigate, so the steps are a
 * labelled list rather than ReUI's tabs. `active` is the step the operator is on.
 */
export function OperatorSteps({
  active,
  label,
  children,
}: {
  active: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <Stepper
      value={active}
      orientation="vertical"
      role="list"
      aria-orientation={undefined}
      aria-label={label}
      className="group/stepper-nav flex flex-col"
    >
      {children}
    </Stepper>
  );
}

/** One step: numbered (a check once done), its title and hint, then its controls. */
export function OperatorStep({
  step,
  active,
  done,
  last = false,
  title,
  description,
  children,
}: {
  step: number;
  active: number;
  done: boolean;
  last?: boolean;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('consoleLayout.steps');
  const state = done ? t('done') : step === active ? t('current') : t('upcoming');
  return (
    <StepperItem
      step={step}
      completed={done}
      role="listitem"
      aria-current={step === active ? 'step' : undefined}
      className="relative flex-row! items-start! justify-start! gap-4"
    >
      <StepperIndicator className="data-[state=inactive]:bg-background data-[state=inactive]:text-muted-foreground data-[state=inactive]:border-border-strong data-[state=active]:ring-foreground/10 size-7 border text-xs font-semibold data-[state=active]:ring-4">
        {done ? <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} /> : step}
      </StepperIndicator>
      {last ? null : (
        <StepperSeparator className="group-data-[state=completed]/step:bg-foreground/60 bg-border absolute top-9 bottom-1 left-3.5 m-0 h-auto! w-px! -translate-x-1/2" />
      )}
      <div className={cn('flex min-w-0 flex-1 flex-col gap-3', !last && 'pb-8')}>
        <div className="flex flex-col gap-1 pt-1">
          <StepperTitle className="text-heading group-data-[state=inactive]/step:text-muted-foreground text-sm leading-snug font-semibold">
            {title}
            <span className="sr-only">: {state}</span>
          </StepperTitle>
          {description ? (
            <StepperDescription className="text-[0.8125rem]">{description}</StepperDescription>
          ) : null}
        </div>
        {children}
      </div>
    </StepperItem>
  );
}
