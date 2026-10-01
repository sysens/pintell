import { CountdownBadge } from '@pintell/ui';
import { useTranslations } from 'next-intl';

/** Narrow no-break space between a figure and its unit: `3 d 04 h`, never split across lines. */
const UNIT_SPACE = ' ';

/** Live time left until a resolved deadline instant. */
export function TenderCountdown({ deadline, className }: { deadline: string; className?: string }) {
  const t = useTranslations('webLayout.countdown');
  const common = useTranslations('common.timeLeft');
  return (
    <CountdownBadge
      deadline={deadline}
      units={{
        day: `${UNIT_SPACE}${t('day')}`,
        hour: `${UNIT_SPACE}${t('hour')}`,
        minute: `${UNIT_SPACE}${t('minute')}`,
        second: `${UNIT_SPACE}${t('second')}`,
      }}
      closedLabel={common('closed')}
      srLabel={t('srLabel')}
      className={className}
    />
  );
}
