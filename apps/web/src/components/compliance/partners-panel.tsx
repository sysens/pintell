'use client';

import type { PartnerSuggestion } from '@pintell/contracts';
import { HandshakeIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { Link } from '@/i18n/navigation';
import { usePartners } from '@/lib/compliance/queries';
import { formatCalendarDate } from '@/lib/format/dates';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';
import { routes } from '@/lib/routes';

import { PanelState } from './panel-state';

function PartnerRow({ partner }: { partner: PartnerSuggestion }) {
  const t = useTranslations('webCompliance.partners');
  const locale = useLocale();
  const country = useUpstreamLabel('country');
  const { company } = partner;
  return (
    <li className="flex flex-col gap-1.5 border-b pb-3 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={routes.company(company.slug)}
          className="text-link text-sm font-semibold hover:underline"
        >
          {company.name}
        </Link>
        {company.country === null ? null : (
          <span className="text-muted-foreground text-xs">{country(company.country)}</span>
        )}
      </div>
      <p className="label-mono text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-heading">
          {t('categoryWins', { count: partner.sameCategoryWins })}
        </span>
        <span aria-hidden="true" className="text-muted-foreground/50">
          /
        </span>
        <span>{t('countryWins', { count: partner.sameCountryWins })}</span>
        <span aria-hidden="true" className="text-muted-foreground/50">
          /
        </span>
        <span>{t('totalWins', { count: company.wins })}</span>
      </p>
      <details className="text-xs">
        <summary className="text-link cursor-pointer font-semibold">
          {t('evidence', { count: partner.evidence.length })}
        </summary>
        <ul className="mt-1.5 flex flex-col gap-1 pl-3">
          {partner.evidence.map((award) => (
            <li key={award.noticeId}>
              <Link href={routes.tender(award.noticeId, award.title)} className="hover:underline">
                {award.title}
              </Link>
              {award.awardDate === null ? null : (
                <span className="text-muted-foreground">
                  {' '}
                  · {formatCalendarDate(award.awardDate, locale)}
                </span>
              )}
              {award.jvPartners.length === 0 ? null : (
                <span className="text-muted-foreground">
                  {' '}
                  · {t('withPartners', { partners: award.jvPartners.join(', ') })}
                </span>
              )}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

/** Joint-venture partner suggestions: companies that won similar work, with the awards that justify each. */
export function PartnersPanel({ tenderId, limit = 5 }: { tenderId: string; limit?: number }) {
  const t = useTranslations('webCompliance.partners');
  const query = usePartners(tenderId, limit);
  return (
    <PanelFrame
      title={t('title')}
      icon={<HandshakeIcon aria-hidden="true" />}
      description={t('lead')}
      action={
        limit < 30 ? (
          <Link
            href={routes.tenderTool(tenderId, 'partners')}
            className="text-link focus-visible:ring-ring rounded-sm text-xs font-semibold outline-none hover:underline focus-visible:ring-2 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
          >
            {t('viewAll')}
          </Link>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        <PanelState data={query.data} error={query.error} onRetry={() => void query.refetch()}>
          {(data) =>
            data.items.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t('none')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.items.map((partner) => (
                  <PartnerRow key={partner.company.slug} partner={partner} />
                ))}
              </ul>
            )
          }
        </PanelState>
      </div>
    </PanelFrame>
  );
}
