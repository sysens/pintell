import { RecordAvatar } from '@/components/market/record-avatar';

/**
 * An expert's photo, or their initials when there is none or it cannot be
 * loaded (the photo host may be blocked by the CSP; the fallback then shows).
 */
export function ExpertAvatar({
  name,
  photoUrl,
  size = 'lg',
  className,
}: {
  name: string;
  photoUrl: string | null;
  size?: 'md' | 'lg' | 'xl';
  className?: string;
}) {
  return (
    <RecordAvatar
      name={name}
      photoUrl={photoUrl}
      shape="person"
      size={size}
      className={className}
    />
  );
}
