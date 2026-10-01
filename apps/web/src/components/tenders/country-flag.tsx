import { cn } from '@pintell/ui';
import { GlobeIcon } from 'lucide-react';

const ISO2 = /^[A-Za-z]{2}$/;

/**
 * The country's flag beside its name, drawn from flag-icons' 4:3 SVGs (the
 * `fi-xx` rules loaded in the root layout), or a globe for a regional bucket.
 * Emoji flags are not used: Windows draws them as bare letters. Always
 * decorative — the name next to it carries the meaning.
 */
export function CountryFlag({ code, className }: { code: string | null; className?: string }) {
  if (code === null || !ISO2.test(code)) {
    return <GlobeIcon aria-hidden="true" className={cn('text-muted-foreground', className)} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        `fi-${code.toLowerCase()}`,
        'inline-block h-[15px] w-5 shrink-0 rounded-[2px] bg-cover bg-center bg-no-repeat ring-1 ring-black/10 dark:ring-white/15',
        className,
      )}
    />
  );
}
