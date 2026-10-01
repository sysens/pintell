'use client';

import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, ComponentProps, KeyboardEvent, ReactNode } from 'react';
import { useCallback, useState } from 'react';

import { cn } from '../lib/cn.js';
import { type StepIndicators, type StepState, useStepItem, useStepper } from './stepper-context.js';

/*
 * The visual parts of ReUI's Stepper (state in stepper-context.tsx). Classes are
 * ReUI's; the trigger registers itself through a React 19 callback ref with
 * cleanup instead of an effect keyed on `ref.current`.
 */
export interface StepperTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
}

export function StepperTrigger({
  asChild = false,
  className,
  children,
  tabIndex,
  ...props
}: StepperTriggerProps) {
  const { state, isLoading, step, isDisabled } = useStepItem();
  const {
    setActiveStep,
    activeStep,
    registerTrigger,
    triggerNodes,
    focusNext,
    focusPrev,
    focusFirst,
    focusLast,
  } = useStepper();
  const [node, setNode] = useState<HTMLButtonElement | null>(null);
  const ref = useCallback(
    (element: HTMLButtonElement | null) => {
      setNode(element);
      if (element === null) {
        return undefined;
      }
      registerTrigger(element, true);
      return () => {
        registerTrigger(element, false);
      };
    },
    [registerTrigger],
  );
  const isSelected = activeStep === step;
  const myIdx = node === null ? -1 : triggerNodes.indexOf(node);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        if (myIdx !== -1) {
          focusNext(myIdx);
        }
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        if (myIdx !== -1) {
          focusPrev(myIdx);
        }
        break;
      case 'Home':
        event.preventDefault();
        focusFirst();
        break;
      case 'End':
        event.preventDefault();
        focusLast();
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        setActiveStep(step);
        break;
    }
  };

  // `asChild` composes onto the consumer's element via Slot, so the trigger
  // keeps its ref, tab semantics and keyboard handlers either way.
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      ref={ref}
      role="tab"
      id={`stepper-tab-${String(step)}`}
      aria-selected={isSelected}
      aria-controls={`stepper-panel-${String(step)}`}
      tabIndex={typeof tabIndex === 'number' ? tabIndex : isSelected ? 0 : -1}
      data-slot="stepper-trigger"
      data-state={state}
      data-loading={isLoading}
      className={cn(
        'focus-visible:border-ring focus-visible:ring-ring/50 inline-flex cursor-pointer items-center outline-none focus-visible:z-10 focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-60',
        'gap-2.5 rounded-full',
        className,
      )}
      onClick={() => {
        setActiveStep(step);
      }}
      onKeyDown={handleKeyDown}
      disabled={isDisabled}
      {...props}
    >
      {children}
    </Comp>
  );
}

function indicatorFor(
  indicators: StepIndicators,
  state: StepState,
  isLoading: boolean,
): ReactNode | undefined {
  return (isLoading ? indicators.loading : undefined) ?? indicators[state];
}

export function StepperIndicator({ children, className }: ComponentProps<'div'>) {
  const { state, isLoading } = useStepItem();
  const { indicators } = useStepper();
  return (
    <div
      data-slot="stepper-indicator"
      data-state={state}
      className={cn(
        'border-background bg-accent text-accent-foreground data-[state=completed]:bg-primary data-[state=completed]:text-primary-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground relative flex size-6 shrink-0 items-center justify-center overflow-hidden',
        'rounded-full text-xs',
        className,
      )}
    >
      <div className="absolute">{indicatorFor(indicators, state, isLoading) ?? children}</div>
    </div>
  );
}

export function StepperSeparator({ className }: ComponentProps<'div'>) {
  const { state } = useStepItem();
  return (
    <div
      data-slot="stepper-separator"
      data-state={state}
      className={cn(
        'bg-muted m-0.5 rounded-sm group-data-[orientation=horizontal]/stepper-nav:h-0.5 group-data-[orientation=horizontal]/stepper-nav:flex-1 group-data-[orientation=vertical]/stepper-nav:h-12 group-data-[orientation=vertical]/stepper-nav:w-0.5',
        className,
      )}
    />
  );
}

export function StepperTitle({ children, className }: ComponentProps<'h3'>) {
  const { state } = useStepItem();
  return (
    <h3
      data-slot="stepper-title"
      data-state={state}
      className={cn('text-sm leading-none font-medium', className)}
    >
      {children}
    </h3>
  );
}

export function StepperDescription({ children, className }: ComponentProps<'div'>) {
  const { state } = useStepItem();
  return (
    <div
      data-slot="stepper-description"
      data-state={state}
      className={cn('text-muted-foreground text-sm', className)}
    >
      {children}
    </div>
  );
}

export function StepperNav({ children, className }: ComponentProps<'nav'>) {
  const { activeStep, orientation } = useStepper();
  return (
    <nav
      data-slot="stepper-nav"
      data-state={activeStep}
      data-orientation={orientation}
      className={cn(
        'group/stepper-nav inline-flex data-[orientation=horizontal]:w-full data-[orientation=horizontal]:flex-row data-[orientation=vertical]:flex-col',
        className,
      )}
    >
      {children}
    </nav>
  );
}

export function StepperPanel({ children, className }: ComponentProps<'div'>) {
  const { activeStep } = useStepper();
  return (
    <div data-slot="stepper-panel" data-state={activeStep} className={cn('w-full', className)}>
      {children}
    </div>
  );
}

export interface StepperContentProps extends ComponentProps<'div'> {
  value: number;
  forceMount?: boolean;
}

export function StepperContent({ value, forceMount, children, className }: StepperContentProps) {
  const { activeStep } = useStepper();
  const isActive = value === activeStep;
  if (forceMount !== true && !isActive) {
    return null;
  }
  return (
    <div
      data-slot="stepper-content"
      data-state={activeStep}
      className={cn('w-full', className, !isActive && 'hidden')}
      hidden={!isActive}
    >
      {children}
    </div>
  );
}
