'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

import { cn } from '../lib/cn.js';

/*
 * ReUI Stepper (reui.io/docs/components/stepper), vendored and split for the
 * 300-line rule: this file holds the state (root, item, contexts), stepper.tsx
 * the visual parts. Adapted to the repository's strict rules — the hooks lint
 * stays on, triggers register through a callback ref (the original never
 * unregistered one), and items carry a `displayName` so `stepsCount` counts
 * them (it was always 0).
 */
export type StepperOrientation = 'horizontal' | 'vertical';
export type StepState = 'active' | 'completed' | 'inactive' | 'loading';

export interface StepIndicators {
  active?: ReactNode;
  completed?: ReactNode;
  inactive?: ReactNode;
  loading?: ReactNode;
}

export interface StepperContextValue {
  activeStep: number;
  setActiveStep: (step: number) => void;
  stepsCount: number;
  orientation: StepperOrientation;
  registerTrigger: (node: HTMLButtonElement, present: boolean) => void;
  triggerNodes: readonly HTMLButtonElement[];
  focusNext: (currentIdx: number) => void;
  focusPrev: (currentIdx: number) => void;
  focusFirst: () => void;
  focusLast: () => void;
  indicators: StepIndicators;
}

export interface StepItemContextValue {
  step: number;
  state: StepState;
  isDisabled: boolean;
  isLoading: boolean;
}

const StepperContext = createContext<StepperContextValue | null>(null);
const StepItemContext = createContext<StepItemContextValue | null>(null);

export function useStepper(): StepperContextValue {
  const ctx = useContext(StepperContext);
  if (ctx === null) {
    throw new Error('useStepper must be used within a Stepper');
  }
  return ctx;
}

export function useStepItem(): StepItemContextValue {
  const ctx = useContext(StepItemContext);
  if (ctx === null) {
    throw new Error('useStepItem must be used within a StepperItem');
  }
  return ctx;
}

const NO_INDICATORS: StepIndicators = {};

function isStepperItem(child: ReactNode): boolean {
  return (
    isValidElement(child) &&
    typeof child.type !== 'string' &&
    'displayName' in child.type &&
    child.type.displayName === 'StepperItem'
  );
}

export interface StepperProps extends HTMLAttributes<HTMLDivElement> {
  defaultValue?: number;
  value?: number;
  onValueChange?: (value: number) => void;
  orientation?: StepperOrientation;
  indicators?: StepIndicators;
}

export function Stepper({
  defaultValue = 1,
  value,
  onValueChange,
  orientation = 'horizontal',
  className,
  children,
  indicators = NO_INDICATORS,
  ...props
}: StepperProps) {
  const [activeStep, setActiveStep] = useState(defaultValue);
  const [triggerNodes, setTriggerNodes] = useState<readonly HTMLButtonElement[]>([]);

  const registerTrigger = useCallback((node: HTMLButtonElement, present: boolean) => {
    setTriggerNodes((previous) => {
      if (!present) {
        return previous.filter((n) => n !== node);
      }
      return previous.includes(node) ? previous : [...previous, node];
    });
  }, []);

  const handleSetActiveStep = useCallback(
    (step: number) => {
      if (value === undefined) {
        setActiveStep(step);
      }
      onValueChange?.(step);
    },
    [value, onValueChange],
  );

  const focusTrigger = useCallback(
    (idx: number) => {
      triggerNodes[idx]?.focus();
    },
    [triggerNodes],
  );

  const contextValue = useMemo<StepperContextValue>(
    () => ({
      activeStep: value ?? activeStep,
      setActiveStep: handleSetActiveStep,
      stepsCount: Children.toArray(children).filter(isStepperItem).length,
      orientation,
      registerTrigger,
      triggerNodes,
      focusNext: (currentIdx) => {
        focusTrigger((currentIdx + 1) % triggerNodes.length);
      },
      focusPrev: (currentIdx) => {
        focusTrigger((currentIdx - 1 + triggerNodes.length) % triggerNodes.length);
      },
      focusFirst: () => {
        focusTrigger(0);
      },
      focusLast: () => {
        focusTrigger(triggerNodes.length - 1);
      },
      indicators,
    }),
    [
      value,
      activeStep,
      handleSetActiveStep,
      children,
      orientation,
      registerTrigger,
      triggerNodes,
      focusTrigger,
      indicators,
    ],
  );

  return (
    <StepperContext.Provider value={contextValue}>
      <div
        role="tablist"
        aria-orientation={orientation}
        data-slot="stepper"
        className={cn('w-full', className)}
        data-orientation={orientation}
        {...props}
      >
        {children}
      </div>
    </StepperContext.Provider>
  );
}

export interface StepperItemProps extends HTMLAttributes<HTMLDivElement> {
  step: number;
  completed?: boolean;
  disabled?: boolean;
  loading?: boolean;
}

export function StepperItem({
  step,
  completed = false,
  disabled = false,
  loading = false,
  className,
  children,
  ...props
}: StepperItemProps) {
  const { activeStep } = useStepper();
  const state: StepState =
    completed || step < activeStep ? 'completed' : activeStep === step ? 'active' : 'inactive';
  const isLoading = loading && step === activeStep;
  const itemContext = useMemo(
    () => ({ step, state, isDisabled: disabled, isLoading }),
    [step, state, disabled, isLoading],
  );

  return (
    <StepItemContext.Provider value={itemContext}>
      <div
        data-slot="stepper-item"
        className={cn(
          'group/step flex items-center justify-center not-last:flex-1 group-data-[orientation=horizontal]/stepper-nav:flex-row group-data-[orientation=vertical]/stepper-nav:flex-col',
          className,
        )}
        data-state={state}
        {...(isLoading ? { 'data-loading': true } : {})}
        {...props}
      >
        {children}
      </div>
    </StepItemContext.Provider>
  );
}
StepperItem.displayName = 'StepperItem';
