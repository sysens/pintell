import { BrandLogo, BrandMark, BRAND_NAME, cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

/**
 * Logo with the "Operator console" line. `inverse` draws it in the surrounding text colour
 * for the near-black auth panel; `mark` keeps only the brand mark for the collapsed
 * sidebar, with the name for screen readers.
 */
export function ConsoleBrand({
  tone = 'default',
  mark = false,
}: {
  tone?: 'default' | 'inverse';
  mark?: boolean;
}) {
  const t = useTranslations('consoleLayout.shell');
  const inverse = tone === 'inverse';
  if (mark) {
    return (
      <span className={cn('flex items-center', inverse ? 'text-current' : 'text-heading')}>
        <BrandMark size={26} />
        <span className="sr-only">
          {BRAND_NAME} · {t('console')}
        </span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1">
      <BrandLogo markSize={22} className={cn('text-[0.9375rem]', inverse && 'text-current')} />
      <span
        className={cn(
          'text-[0.6875rem] leading-none font-medium tracking-[0.04em] whitespace-nowrap uppercase',
          inverse ? 'opacity-70' : 'text-muted-foreground',
        )}
      >
        {t('console')}
      </span>
    </span>
  );
}
