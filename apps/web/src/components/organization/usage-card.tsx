import type { OrganizationUsage } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Progress } from '@pintell/ui';
import { GaugeIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { formatInstant } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';

const microHeading = 'text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase';

/** This period's model-token allowance: used, held by answers still streaming, left, and when it renews. */
export function UsageCard({
  usage,
  locale,
  timeZone,
}: {
  usage: OrganizationUsage | null;
  locale: Locale;
  timeZone: string;
}) {
  const t = useTranslations('webOrganization.usage');
  const icon = <GaugeIcon aria-hidden="true" />;
  if (usage === null) {
    return (
      <DetailSection title={t('title')} icon={icon}>
        <p className="text-muted-foreground text-sm">{t('unavailable')}</p>
      </DetailSection>
    );
  }
  const { quota } = usage;
  const number = (value: number): string => formatNumber(value, locale);
  const consumed = quota.used + quota.reserved;
  const busiest = Math.max(...usage.byMember.map((member) => member.totalTokens), 1);
  return (
    <DetailSection
      title={t('title')}
      icon={icon}
      description={t('resets', { date: formatInstant(quota.resetsAt, locale, timeZone).date })}
    >
      <div className="flex flex-col gap-4 text-sm">
        {quota.limit === null ? (
          <p className="text-foreground">{t('unlimited', { used: number(quota.used) })}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-heading text-2xl font-semibold tracking-tight tabular-nums">
              {number(consumed)}
              <span className="text-muted-foreground text-sm font-normal">
                {' '}
                / {number(quota.limit)}
              </span>
            </p>
            <Progress
              value={Math.min(consumed, quota.limit)}
              max={Math.max(quota.limit, 1)}
              aria-label={t('used', { used: number(consumed), limit: number(quota.limit) })}
              className="h-1.5"
            />
            <p className="text-muted-foreground text-xs">
              {t('remaining', {
                remaining: number(quota.remaining ?? 0),
                reserved: number(quota.reserved),
              })}
            </p>
          </div>
        )}
        {usage.byMember.length > 0 ? (
          <section className="flex flex-col gap-2.5 border-t pt-4">
            <h3 className={microHeading}>{t('byMember')}</h3>
            <ul className="flex flex-col gap-2.5 text-xs">
              {usage.byMember.map((member) => (
                <li key={member.userId} className="flex flex-col gap-1">
                  <span className="flex justify-between gap-3">
                    <span className="text-foreground truncate font-medium">
                      {member.name ?? t('unnamed')}
                    </span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {t('memberLine', {
                        requests: member.requests,
                        tokens: number(member.totalTokens),
                      })}
                    </span>
                  </span>
                  <span aria-hidden="true" className="bg-muted h-1 overflow-hidden rounded-full">
                    <span
                      className="bg-primary block h-full rounded-full"
                      style={{ width: `${String((member.totalTokens / busiest) * 100)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {usage.history.length > 1 ? (
          <section className="flex flex-col gap-2 border-t pt-4">
            <h3 className={microHeading}>{t('history')}</h3>
            <table className="w-full text-xs">
              <caption className="sr-only">{t('history')}</caption>
              <thead>
                <tr className="text-muted-foreground text-left">
                  <th scope="col" className="py-1.5 font-medium">
                    {t('period')}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    {t('requests')}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    {t('tokens')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {usage.history.map((period) => (
                  <tr key={period.period} className="border-t">
                    <td className="py-1.5 tabular-nums">{period.period}</td>
                    <td className="py-1.5 text-right tabular-nums">{number(period.requests)}</td>
                    <td className="py-1.5 text-right tabular-nums">{number(period.totalTokens)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}
      </div>
    </DetailSection>
  );
}
