import { Avatar, AvatarFallback, AvatarImage, cn } from '@pintell/ui';

import { initialsOf } from './record-initials';

const SIZES = {
  sm: { box: 'size-8', text: 'text-[0.6875rem]' },
  md: { box: 'size-10', text: 'text-xs' },
  lg: { box: 'size-12', text: 'text-sm' },
  xl: { box: 'size-16', text: 'text-lg' },
} as const;

export interface RecordAvatarProps {
  name: string;
  /** A published picture; the initials show while it loads or when it cannot be loaded. */
  photoUrl?: string | null;
  /** People are round, organisations square, as in ReUI's avatar examples. */
  shape?: 'person' | 'organization';
  size?: keyof typeof SIZES;
  className?: string;
}

/**
 * A person's or an organisation's picture, or their initials on the brand
 * accent. Decorative: the name beside it is what names the record.
 */
export function RecordAvatar({
  name,
  photoUrl = null,
  shape = 'organization',
  size = 'md',
  className,
}: RecordAvatarProps) {
  const radius = shape === 'person' ? 'rounded-full' : 'rounded-md';
  return (
    <Avatar
      aria-hidden="true"
      className={cn('ring-border shrink-0 ring-1', radius, SIZES[size].box, className)}
    >
      {photoUrl === null ? null : (
        <AvatarImage src={photoUrl} alt="" referrerPolicy="no-referrer" className="object-cover" />
      )}
      <AvatarFallback
        className={cn(
          'bg-muted text-foreground font-semibold tracking-wide',
          SIZES[size].text,
          radius,
        )}
      >
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );
}
