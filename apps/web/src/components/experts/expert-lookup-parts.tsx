'use client';

import type { ExpertLookupDateSource, ExpertLookupEmail } from '@pintell/contracts';
import { INTL_LOCALE_TAGS, type Locale, uzMonthName } from '@pintell/i18n';
import { Badge } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/format/dates';

const PARTIAL = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/u;

/** `2027`, `2027-12` or `2027-12-31`, said as exactly as it was found. */
export function partialDate(value: string, locale: Locale): string {
  const match = PARTIAL.exec(value);
  if (match === null) {
    return value;
  }
  const [, year, month, day] = match;
  if (month === undefined) {
    return year ?? value;
  }
  if (day !== undefined) {
    return formatCalendarDate(value, locale);
  }
  if (locale === 'uz') {
    return `${String(year)}-yil ${uzMonthName(Number(month) - 1)}`;
  }
  return new Intl.DateTimeFormat(INTL_LOCALE_TAGS[locale], {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.UTC(Number(year), Number(month) - 1, 1));
}

/**
 * An address with what is known of it without asking its owner: whether it
 * takes mail, whether a second provider found the same one, and, for a work
 * address, whether it is on the present employer's domain.
 */
export function Email({ label, email }: { label: string; email: ExpertLookupEmail | null }) {
  const t = useTranslations('webExperts.lookup');
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {email === null ? (
          <span className="text-muted-foreground">{t('notFound')}</span>
        ) : (
          <>
            {email.status === 'invalid' ? (
              <span className="break-all line-through">{email.address}</span>
            ) : (
              <a
                className="break-all underline underline-offset-2"
                href={`mailto:${email.address}`}
              >
                {email.address}
              </a>
            )}
            <Badge
              variant={email.status === 'verified' ? 'success-light' : 'outline'}
              size="sm"
              radius="full"
            >
              {t(`status.${email.status}`)}
            </Badge>
            {email.confirmedBy === null ? null : (
              <Badge variant="success-light" size="sm" radius="full">
                {t('confirmed')}
              </Badge>
            )}
            {email.atEmployer === null ? null : (
              <Badge
                variant={email.atEmployer ? 'success-light' : 'outline'}
                size="sm"
                radius="full"
              >
                {t(email.atEmployer ? 'atEmployer.yes' : 'atEmployer.no')}
              </Badge>
            )}
          </>
        )}
      </dd>
    </div>
  );
}

/** The page a date was read on: whose it is, when it was published, and its own words. */
export function DateSource({ source }: { source: ExpertLookupDateSource }) {
  const t = useTranslations('webExperts.lookup');
  const locale = useLocale();
  return (
    <>
      <blockquote className="text-muted-foreground text-xs leading-relaxed">
        “{source.quote}”
      </blockquote>
      <p className="text-muted-foreground text-xs">
        {[
          t(`sourceKind.${source.kind}`),
          source.published === null
            ? null
            : t('published', { date: formatCalendarDate(source.published, locale) }),
        ]
          .filter((part) => part !== null)
          .join(' · ')}
      </p>
      <a
        className="text-xs break-all underline underline-offset-2"
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('source')}: {source.title ?? source.url}
      </a>
    </>
  );
}
