import { useTranslations } from 'next-intl';

import { RadarFold } from './radar-signal-notes';

const ITEMS = ['amendments', 'links', 'owners', 'media', 'banks', 'step'] as const;

/**
 * What the radar does not check (docs/RADAR.md "Limits"), each with how and
 * where to check it by hand, so a quiet radar is not read as a full review.
 */
export function RadarManualChecks() {
  const t = useTranslations('webTenders.radarGuide.manual');
  return (
    <div className="border-t px-4 py-1.5">
      <RadarFold label={t('title')}>
        <div className="flex flex-col gap-1.5 py-2 pl-5 text-xs leading-relaxed">
          <p className="text-muted-foreground">{t('lead')}</p>
          <ul className="flex flex-col gap-1.5">
            {ITEMS.map((item) => (
              <li key={item}>
                <span className="text-heading font-medium">{t(`items.${item}.name`)}</span>
                <span className="text-muted-foreground"> — {t(`items.${item}.how`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </RadarFold>
    </div>
  );
}
