import { Badge, cn, type BadgeVariant } from '@pintell/ui';
import type { ReactNode } from 'react';

/** What a status means to an operator, independent of which enum it comes from. */
export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/** ReUI's light badge pairs; `closed` is the quiet grey of the design system. */
const VARIANT: Readonly<Record<Tone, BadgeVariant>> = {
  success: 'success-light',
  warning: 'warning-light',
  danger: 'destructive-light',
  info: 'info-light',
  neutral: 'closed',
};

/**
 * A status badge coloured by tone, ReUI style: a light tint with a leading dot (or the
 * given icon). The text always states the status; colour and dot only repeat it.
 */
export function ToneBadge({
  tone,
  icon,
  children,
  className,
}: {
  tone: Tone;
  /** Replaces the dot, e.g. a shield for "Super-admin". Pass it `aria-hidden`. */
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Badge variant={VARIANT[tone]} data-tone={tone} className={cn('gap-1.5', className)}>
      {icon ?? <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </Badge>
  );
}
