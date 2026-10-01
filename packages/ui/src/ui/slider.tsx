'use client';

import { Slider as SliderPrimitive } from 'radix-ui';
import { useMemo, type ComponentProps } from 'react';

import { cn } from '../lib/cn.js';

export interface SliderProps extends ComponentProps<typeof SliderPrimitive.Root> {
  /** Accessible name of each thumb, in order ("Minimum budget", "Maximum budget"). */
  thumbLabels?: readonly string[];
  /**
   * What a screen reader announces for a thumb of a controlled slider, when
   * the raw number means little (a step index, an amount).
   */
  getValueText?: (value: number, index: number) => string;
}

/** shadcn/ui slider: one thumb per value, so `[min, max]` draws a range. */
export function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabels,
  getValueText,
  ...props
}: SliderProps) {
  const values = useMemo(
    () => value ?? defaultValue ?? [min, max],
    [value, defaultValue, min, max],
  );
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        'relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="bg-input relative grow overflow-hidden rounded-full data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="bg-primary absolute data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
        />
      </SliderPrimitive.Track>
      {values.map((thumbValue, index) => (
        <SliderPrimitive.Thumb
          // Thumbs are positional: the first is always the lower bound.
          key={index}
          data-slot="slider-thumb"
          aria-label={thumbLabels?.[index]}
          aria-valuetext={
            value === undefined || getValueText === undefined
              ? undefined
              : getValueText(thumbValue, index)
          }
          className="border-primary bg-background ring-ring/30 block size-4 shrink-0 cursor-grab rounded-full border shadow-sm transition-[color,box-shadow] duration-150 hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden active:cursor-grabbing disabled:pointer-events-none disabled:opacity-50"
        />
      ))}
    </SliderPrimitive.Root>
  );
}
