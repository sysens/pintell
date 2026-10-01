import { useTranslations } from 'next-intl';

import { ToneBadge, type Tone } from '@/components/data/tone-badge';
import type { AppEnvironment } from '@/env';

const TONE: Readonly<Record<AppEnvironment, Tone>> = {
  development: 'info',
  ci: 'neutral',
  staging: 'warning',
  production: 'danger',
};

/** Which deployment this is, always in view, so a production click is never a surprise. */
export function EnvironmentBadge({ environment }: { environment: AppEnvironment }) {
  const t = useTranslations('consoleLayout.environment');
  return (
    <ToneBadge tone={TONE[environment]}>
      <span className="sr-only">{t('label')}: </span>
      {t(environment)}
    </ToneBadge>
  );
}
