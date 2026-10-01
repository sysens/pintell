'use client';

import {
  Badge,
  Button,
  cn,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@pintell/ui';
import { SlidersHorizontalIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** The facet sidebar in a side sheet on small screens, behind a "Filters" button. */
export function MobileFilters({
  title,
  triggerLabel,
  activeCount,
  className,
  children,
}: {
  title: string;
  triggerLabel: string;
  activeCount: number;
  /** Sizing of the trigger; it spans its container by default. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className={cn('bg-background w-full justify-center max-sm:h-11', className)}
        >
          <SlidersHorizontalIcon aria-hidden="true" />
          {triggerLabel}
          {activeCount > 0 ? (
            <Badge variant="primary-light" radius="full" className="tabular-nums">
              {activeCount}
            </Badge>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[min(22rem,100vw-3rem)] overflow-y-auto">
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="sr-only">{triggerLabel}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
