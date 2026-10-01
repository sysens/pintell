'use client';

import { Avatar, AvatarFallback, AvatarImage, cn } from '@pintell/ui';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

/**
 * The expert's photo from object storage (its origin is in the CSP), or initials when
 * there is none or it fails to load. `alt` is empty where the name is printed next to it.
 */
export function ExpertAvatar({
  name,
  photoUrl,
  alt,
  className,
}: {
  name: string;
  photoUrl: string | null;
  alt: string;
  className?: string;
}) {
  return (
    <Avatar className={cn('rounded-md', className)}>
      {photoUrl === null ? null : <AvatarImage src={photoUrl} alt={alt} />}
      <AvatarFallback className="rounded-md" aria-hidden="true">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
