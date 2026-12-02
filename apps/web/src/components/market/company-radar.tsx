import type { CompanyRadar, CompanySanction } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { RadarIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { SeverityMark } from '@/components/tender-detail/radar-signal-row';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { routes } from '@/lib/routes';

import { DetailSection } from './detail-section';

const ROW = 'grid gap-x-4 gap-y-1.5 px-4 py-3.5 @3xl:grid-cols-[9rem_minmax(0,1fr)]';

function SanctionRow({ sanction }: { sanction: CompanySanction }) {
  const t = useTranslations('webTenders.radar.company');
  const radar = useTranslations('webTenders.radar');
  const locale = useLocale();
  const date = (value: string | null) =>
    value === null ? radar('noValue') : formatCalendarDate(value, locale);
  const period =
    sanction.until === null
      ? radar('periodOpen', { from: date(sanction.from) })
      : radar('period', { from: date(sanction.from), until: date(sanction.until) });
  const notes = [
    sanction.barsBankTenders === true ? t('barsBank') : t('notEstablished'),
    sanction.match === 'similar' ? t('similar') : null,
    sanction.sameCountry === false ? t('otherCountry') : null,
  ].filter((note): note is string => note !== null);
  return (
    <li className="@container">
      <div className={ROW}>
        <p className="label-mono text-heading inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              'size-2 shrink-0',
              sanction.activeToday ? 'bg-destructive' : 'bg-muted-foreground',
            )}
          />
          {sanction.activeToday ? t('active') : t('ended')}
        </p>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-heading text-sm font-semibold break-words">{sanction.listed}</p>
          <p className="text-sm">
            {[sanction.sanctionedBy, period, sanction.practice, sanction.country]
              .filter((part): part is string => part !== null && part !== '')
              .join(' · ')}
          </p>
          <p className="text-muted-foreground text-xs">{notes.join(' ')}</p>
        </div>
      </div>
    </li>
  );
}

/**
 * A company's risk radar on its page: the debarment list against its name,
 * and the awards it took part in that the radar's award checks flagged, each
 * linking to the tender page that shows why (docs/RADAR.md).
 */
export function CompanyRadarPanel({ radar }: { radar: CompanyRadar }) {
  const t = useTranslations('webTenders.radar.company');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const checkedOn =
    radar.sanctionsCheckedAt === null
      ? null
      : formatCalendarDate(radar.sanctionsCheckedAt.slice(0, 10), locale);
  return (
    <DetailSection
      id="company-radar"
      title={t('title')}
      icon={<RadarIcon aria-hidden="true" />}
      description={t('description')}
      flush
    >
      <section aria-labelledby="company-radar-sanctions">
        <h3 id="company-radar-sanctions" className="label-mono text-heading px-4 pt-3.5 pb-2">
          {t('sanctionsTitle')}
        </h3>
        {radar.sanctions.length === 0 ? (
          <p className="text-muted-foreground px-4 pb-3.5 text-sm">
            {checkedOn === null ? t('noList') : t('sanctionsNone', { date: checkedOn })}
          </p>
        ) : (
          <ul className="divide-y border-t">
            {radar.sanctions.map((sanction) => (
              <SanctionRow key={`${sanction.listed}-${sanction.from ?? ''}`} sanction={sanction} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="company-radar-awards" className="border-t">
        <h3 id="company-radar-awards" className="label-mono text-heading px-4 pt-3.5 pb-2">
          {t('awardsTitle')}
        </h3>
        <p className="text-muted-foreground px-4 pb-3 text-sm">
          {radar.awardsChecked === 0
            ? t('awardsNotRead')
            : t('awardsSummary', { flagged: radar.awards.length, checked: radar.awardsChecked })}
        </p>
        {radar.awards.length === 0 ? null : (
          <ul className="divide-y border-t">
            {radar.awards.map((award) => (
              <li key={award.noticeId} className="@container">
                <div className={ROW}>
                  <SeverityMark severity={award.severity} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <Link
                      href={`${routes.tender(award.noticeId, award.title)}#radar`}
                      className="text-heading focus-visible:ring-ring rounded-sm text-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                    >
                      {award.title}
                    </Link>
                    <p className="label-mono text-muted-foreground">
                      {[
                        enums(`bidderRole.${award.role}`),
                        award.awardDate === null
                          ? null
                          : formatCalendarDate(award.awardDate, locale),
                      ]
                        .filter((part): part is string => part !== null)
                        .join(' · ')}
                    </p>
                    <p className="text-sm">
                      {award.codes.map((code) => enums(`radarCode.${code}`)).join(' · ')}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </DetailSection>
  );
}
