import { cn } from '@pintell/ui';
import { CircleAlertIcon, InfoIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** A one-line note at the top of a viewer: why nothing is marked, or why nothing loaded. */
export function ViewerNote({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error';
  children: ReactNode;
}) {
  const Icon = tone === 'error' ? CircleAlertIcon : InfoIcon;
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mb-3 flex items-start gap-2 rounded-md border px-3 py-2 text-xs',
        tone === 'error'
          ? 'border-destructive/30 bg-destructive/5 text-destructive'
          : 'border-sky/30 bg-sky/5 text-foreground',
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
