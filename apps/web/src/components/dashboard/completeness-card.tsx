import type { AccountType, VendorProfile } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Button } from '@pintell/ui';
import { ArrowRightIcon, UserRoundPenIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { Link } from '@/i18n/navigation';
import { profileCompleteness } from '@/lib/dashboard/completeness';
import { formatInstant } from '@/lib/format/dates';
import { routes } from '@/lib/routes';

/**
 * How complete the account's own profile is (the company's or the expert's),
 * as a figure and a bar, with the way to it. Every eligibility check reads
 * this profile, so the card says what an empty one costs.
 */
export function CompletenessCard({
  accountType,
  profile,
  locale,
  timeZone,
}: {
  accountType: AccountType;
  profile: VendorProfile | null;
  locale: Locale;
  timeZone: string;
}) {
  const t = useTranslations('webDashboard');
  const action = (
    <Button asChild variant="outline" size="sm">
      <Link href={routes.profile}>
        {t(`${accountType}.profileAction`)}
        <ArrowRightIcon aria-hidden="true" />
      </Link>
    </Button>
  );
  const frame = {
    title: t(`${accountType}.profileTitle`),
    icon: <UserRoundPenIcon aria-hidden="true" />,
    action,
  };
  if (profile === null) {
    return (
      <DetailSection {...frame}>
        <p className="text-muted-foreground text-sm">{t('completeness.unavailable')}</p>
      </DetailSection>
    );
  }
  const completeness = profileCompleteness(profile, accountType);
  return (
    <DetailSection {...frame}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-heading text-2xl font-semibold tabular-nums">
            {t('completeness.percent', { percent: completeness.percent })}
          </p>
          <p className="text-muted-foreground text-sm tabular-nums">
            {t('completeness.sections', {
              done: completeness.sections.done,
              total: completeness.sections.total,
            })}
          </p>
        </div>
        <div
          role="progressbar"
          aria-label={t('completeness.label')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completeness.percent}
          className="bg-muted h-2 overflow-hidden rounded-full"
        >
          <span
            className="bg-primary block h-full rounded-full transition-[width] duration-150"
            style={{ width: `${String(completeness.percent)}%` }}
          />
        </div>
        <p className="text-muted-foreground text-sm">
          {profile.updatedAt === null
            ? t('completeness.notSaved')
            : t('completeness.saved', {
                date: formatInstant(profile.updatedAt, locale, timeZone).date,
              })}
        </p>
      </div>
    </DetailSection>
  );
}
