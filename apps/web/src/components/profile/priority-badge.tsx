'use client';

import type { ProfilePriority } from '@pintell/contracts';
import { Badge, cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

/**
 * The M3 onboarding priority in words (required, recommended, later), drawn
 * in the neutral palette: a stronger outline for required, never a colour.
 */
export function PriorityBadge({ priority }: { priority: ProfilePriority }) {
  const t = useTranslations('enums.profilePriority');
  return (
    <Badge
      variant="outline"
      size="sm"
      radius="full"
      className={cn(
        'shrink-0 font-medium',
        priority === 'P1' ? 'border-foreground/40 text-foreground' : 'text-muted-foreground',
      )}
    >
      {t(priority)}
    </Badge>
  );
}
