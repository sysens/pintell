'use client';

import { ClockIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import { cn } from '../../lib/cn.js';
import { Badge, type BadgeProps, type BadgeVariant } from '../../ui/badge.js';
import {
  DAY_MS,
  MINUTE_MS,
  SECOND_MS,
  formatTimeLeft,
  timeLeft,
  type CountdownUnits,
} from './time-left.js';

function systemNow(): number {
  return Date.now();
}

export interface CountdownBadgeProps extends Omit<BadgeProps, 'children' | 'variant' | 'asChild'> {
  /** ISO 8601 instant the countdown runs to (a resolved deadline, not a bare date). */
  deadline: string;
  units: CountdownUnits;
  /** Shown once the deadline has passed. */
  closedLabel: string;
  /** Visually hidden prefix for screen readers, e.g. "Time left". */
  srLabel?: string;
  /** Below this remaining time the badge turns amber. Defaults to one day. */
  soonWithinMs?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
}

/**
 * Live time left until a deadline, as a status badge: green while open, amber
 * when closing soon, grey once closed. Ticks every second in the last day and
 * every minute before that. Renders nothing for an unparseable `deadline`
 * rather than counting down to a wrong instant.
 */
export function CountdownBadge({
  deadline,
  units,
  closedLabel,
  srLabel,
  soonWithinMs = DAY_MS,
  now = systemNow,
  className,
  ...props
}: CountdownBadgeProps) {
  const target = Date.parse(deadline);
  const valid = !Number.isNaN(target);
  const [nowMs, setNowMs] = useState(now);
  const parts = timeLeft(valid ? target : 0, nowMs);
  const closed = parts.totalMs === 0;
  const lastDay = !closed && parts.totalMs < DAY_MS;

  useEffect(() => {
    if (!valid || closed) {
      return undefined;
    }
    const timer = setInterval(
      () => {
        setNowMs(now());
      },
      lastDay ? SECOND_MS : MINUTE_MS,
    );
    return () => {
      clearInterval(timer);
    };
  }, [valid, closed, lastDay, now]);

  if (!valid) {
    return null;
  }

  const variant: BadgeVariant = closed
    ? 'closed'
    : parts.totalMs < soonWithinMs
      ? 'closing-soon'
      : 'open';

  return (
    <Badge
      data-slot="countdown-badge"
      data-tone={variant}
      variant={variant}
      role="timer"
      className={cn('tabular-nums', className)}
      {...props}
    >
      <ClockIcon aria-hidden="true" />
      {srLabel ? <span className="sr-only">{srLabel} </span> : null}
      {/* Server and browser clocks differ by the render delay; the browser value wins. */}
      <time dateTime={deadline} suppressHydrationWarning>
        {closed ? closedLabel : formatTimeLeft(parts, units)}
      </time>
    </Badge>
  );
}
