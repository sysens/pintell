import type { TenderDetail } from '@pintell/contracts';
import {
  BanknoteIcon,
  CalendarCheckIcon,
  CalendarIcon,
  FileSignatureIcon,
  GavelIcon,
  LandmarkIcon,
  LayersIcon,
  TagIcon,
  TimerIcon,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { CountryFlag } from '@/components/tenders/country-flag';
import { useBudgetText } from '@/components/tenders/use-budget-text';
import { formatCalendarDate, formatInstant, zoneCity } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { countryList, upstreamLabel } from '@/lib/i18n/upstream';
import { countryIso2 } from '@/lib/tenders/country-codes';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';

import { OpportunityBlock } from './opportunity-block';

interface Fact {
  id: string;
  label: string;
  icon: ReactNode;
  value: ReactNode;
  /** A second line under the value (the deadline's time zone). */
  note?: string;
}

function Icon({ icon: Glyph }: { icon: LucideIcon }) {
  return <Glyph aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />;
}

/**
 * The facts a bid team decides on, in a hairline grid under the title: the
 * money first (budget, deadline, project cost), then where, what and how. A
 * fact the bank does not publish is left out rather than shown as a dash.
 */
export function KeyFacts({ tender, viewer }: { tender: TenderDetail; viewer: DetailViewer }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.facts');
  const sections = useTranslations('webTenders.sections');
  const enums = useTranslations('enums');
  const budgetText = useBudgetText();
  const opportunity = tender.access === 'full' ? tender.opportunity : null;
  const months = opportunity?.engagementMonths ?? null;
  const [country] = tender.countries;
  const deadline = tender.deadline;
  const zone = deadline?.timezone ?? null;
  const local =
    deadline === null || zone === null || deadline.localTime === null
      ? null
      : formatInstant(deadline.at, locale, zone);
  const budget = tender.budget;
  const facts: Fact[] = [
    {
      id: 'budget',
      label: t('budget'),
      icon: <Icon icon={BanknoteIcon} />,
      value: budget === null ? null : budgetText(budget),
    },
    {
      id: 'deadline',
      label: t('deadline'),
      icon: <Icon icon={CalendarCheckIcon} />,
      value:
        deadline === null
          ? null
          : local === null
            ? formatCalendarDate(deadline.date, locale)
            : t('deadlineAt', { date: local.date, time: local.time }),
      note:
        local === null || zone === null ? undefined : t('deadlineZone', { zone: zoneCity(zone) }),
    },
    {
      id: 'projectCost',
      label: t('projectCost'),
      icon: <Icon icon={LandmarkIcon} />,
      value: tender.projectAmount === null ? null : formatMoney(tender.projectAmount, locale),
    },
    {
      id: 'published',
      label: t('published'),
      icon: <Icon icon={CalendarIcon} />,
      value: tender.publishedOn === null ? null : formatCalendarDate(tender.publishedOn, locale),
    },
    {
      // An announced call's planned opening (EC forecasts); the feed never sends it as `published`.
      id: 'opens',
      label: t('opens'),
      icon: <Icon icon={CalendarIcon} />,
      value:
        tender.plannedOpeningOn === null
          ? null
          : formatCalendarDate(tender.plannedOpeningOn, locale),
    },
    {
      id: 'country',
      label: t('country'),
      icon: <CountryFlag code={country === undefined ? null : countryIso2(country)} />,
      // A regional notice names no country, or names some under the funder's region.
      value:
        tender.countries.length > 0
          ? countryList(locale, tender.countries)
          : tender.regionLabel === null
            ? null
            : upstreamLabel(locale, 'country', tender.regionLabel),
    },
    {
      id: 'sectors',
      label: t('sectors'),
      icon: <Icon icon={TagIcon} />,
      value:
        tender.sectors.length === 0
          ? null
          : tender.sectors.map((sector) => enums(`sector.${sector}`)).join(', '),
    },
    {
      id: 'category',
      label: t('category'),
      icon: <Icon icon={LayersIcon} />,
      value:
        tender.category === 'unknown'
          ? null
          : tender.subcategory === null
            ? enums(`category.${tender.category}`)
            : `${enums(`categoryShort.${tender.category}`)} · ${enums(`subcategoryShort.${tender.subcategory}`)}`,
    },
    {
      id: 'method',
      label: t('method'),
      icon: <Icon icon={GavelIcon} />,
      value:
        tender.procurementMethodName === null
          ? tender.procurementMethodCode
          : upstreamLabel(locale, 'procurementMethod', tender.procurementMethodName),
    },
    {
      id: 'engagement',
      label: t('engagement'),
      icon: <Icon icon={TimerIcon} />,
      value: months === null ? null : t('months', { count: months }),
    },
    {
      id: 'contractType',
      label: t('contractType'),
      icon: <Icon icon={FileSignatureIcon} />,
      value: opportunity?.contractType ?? null,
    },
  ];
  const shown = facts.filter((fact) => fact.value !== null && fact.value !== '');
  return (
    <OpportunityBlock id="key-facts" viewer={viewer} title={sections('keyFacts')} chrome="bare">
      {/* Cells draw their right and bottom rules; the frame clips the outer ones. */}
      <dl className="bg-card grid grid-cols-2 overflow-hidden rounded-xl border shadow-xs sm:grid-cols-3 lg:grid-cols-5">
        {shown.map((fact) => (
          <div
            key={fact.id}
            className="-mr-px -mb-px flex min-w-0 flex-col gap-1 border-r border-b px-3.5 py-3"
          >
            <dt className="text-muted-foreground flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
              {fact.icon}
              {fact.label}
            </dt>
            <dd className="text-heading text-[0.8125rem] leading-snug font-semibold break-words">
              {fact.value}
              {fact.note === undefined ? null : (
                <span className="text-muted-foreground block text-xs font-normal">{fact.note}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </OpportunityBlock>
  );
}
