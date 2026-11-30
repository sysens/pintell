import type { TenderListItem } from '@pintell/contracts';
import { ListCard, ListCardFact, ListCardMeta } from '@pintell/ui';
import {
  BanknoteIcon,
  CalendarIcon,
  FileTextIcon,
  FolderIcon,
  GavelIcon,
  LandmarkIcon,
  LayersIcon,
  TagIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { countryIso2 } from '@/lib/tenders/country-codes';
import { funderLabel } from '@/lib/tenders/funder-name';

import { CountryFlag } from './country-flag';
import { ForecastBadge } from './forecast-badge';
import { FunderMark } from './funder-mark';
import { StageBadge } from './stage-badge';
import { TenderCountdown } from './tender-countdown';
import { useBudgetText } from './use-budget-text';

/** Whether two texts read the same, ignoring case and spacing. */
function sameText(left: string, right: string): boolean {
  const normal = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
  return normal(left) === normal(right);
}

function Separator() {
  return (
    <span aria-hidden="true" className="text-muted-foreground/60">
      ·
    </span>
  );
}

/**
 * One tender in a result list, laid out like a DevelopmentAid search row:
 * identity (bank mark, bank / notice type / reference, title, project and
 * posting date), a details column (country, sectors, category, method, the
 * tender's budget, project financing) and the stage column with the deadline
 * and, while open, a live countdown. A forecast is marked as one in place of
 * its stage, and says it is not open yet rather than that it has no deadline.
 */
export function TenderRow({
  tender,
  headingLevel = 3,
  variant = 'card',
}: {
  tender: TenderListItem;
  headingLevel?: 2 | 3;
  /** `row` inside a framed result list, `card` standing alone (home page, profiles). */
  variant?: 'card' | 'row';
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.row');
  const facts = useTranslations('webTenders.rowFacts');
  const enums = useTranslations('enums');
  const forecast = useTranslations('webTenders.forecast');
  const budgetText = useBudgetText();
  // A pipeline notice is named after its project; the line would only repeat the title.
  const project =
    tender.projectName === null || sameText(tender.projectName, tender.title)
      ? null
      : tender.projectName;
  const [firstCountry, ...otherCountries] = tender.countries;
  // A regional notice with no country shows the funder's region (globe icon) instead.
  const location =
    firstCountry === undefined
      ? tender.regionLabel === null
        ? null
        : upstreamLabel(locale, 'country', tender.regionLabel)
      : otherCountries.length === 0
        ? upstreamLabel(locale, 'country', firstCountry)
        : t('moreCountries', {
            country: upstreamLabel(locale, 'country', firstCountry),
            count: otherCountries.length,
          });
  // "Unclassified" is a processing state, not a fact about the tender.
  const category =
    tender.category === 'unknown'
      ? null
      : tender.subcategory === null
        ? enums(`category.${tender.category}`)
        : `${enums(`categoryShort.${tender.category}`)} · ${enums(`subcategoryShort.${tender.subcategory}`)}`;
  const [firstSector, secondSector, ...moreSectors] = tender.sectors;
  const sectors =
    firstSector === undefined
      ? null
      : [firstSector, secondSector]
          .flatMap((sector) => (sector === undefined ? [] : [enums(`sector.${sector}`)]))
          .join(', ') +
        (moreSectors.length === 0 ? '' : ` ${t('moreSectors', { count: moreSectors.length })}`);
  const method =
    tender.procurementMethodName === null
      ? tender.procurementMethodCode
      : upstreamLabel(locale, 'procurementMethod', tender.procurementMethodName);
  return (
    <ListCard
      variant={variant}
      headingLevel={headingLevel}
      media={<FunderMark source={tender.source} funderName={tender.funderName} />}
      eyebrow={
        <>
          <span className="text-foreground font-semibold">
            {funderLabel(tender, (source) => enums(`sourceShort.${source}`))}
          </span>
          <Separator />
          <span>
            {tender.noticeType === ''
              ? t('noticeFallback')
              : upstreamLabel(locale, 'noticeType', tender.noticeType)}
          </span>
          {tender.referenceNo === null ? null : (
            <>
              <Separator />
              <span>{t('reference', { reference: tender.referenceNo })}</span>
            </>
          )}
        </>
      }
      title={<Link href={routes.tender(tender.id, tender.title)}>{tender.title}</Link>}
      meta={
        <>
          {project === null ? null : (
            <ListCardMeta icon={<FolderIcon />} className="max-w-full">
              <span className="sr-only">{facts('project')}: </span>
              <span className="line-clamp-1">{project}</span>
            </ListCardMeta>
          )}
          {tender.publishedOn === null ? null : (
            <ListCardMeta icon={<CalendarIcon />} label={`${t('posted')}:`}>
              {formatCalendarDate(tender.publishedOn, locale)}
            </ListCardMeta>
          )}
          {tender.hasDocuments ? (
            <ListCardMeta icon={<FileTextIcon />}>{t('documents')}</ListCardMeta>
          ) : null}
        </>
      }
      details={
        <>
          {location === null ? null : (
            <ListCardFact
              icon={
                <CountryFlag code={firstCountry === undefined ? null : countryIso2(firstCountry)} />
              }
              label={facts('country')}
            >
              {location}
            </ListCardFact>
          )}
          {sectors === null ? null : (
            <ListCardFact icon={<TagIcon />} label={facts('sectors')}>
              <span className="line-clamp-2">{sectors}</span>
            </ListCardFact>
          )}
          {category === null ? null : (
            <ListCardFact icon={<LayersIcon />} label={facts('category')}>
              {category}
            </ListCardFact>
          )}
          {method === null ? null : (
            <ListCardFact icon={<GavelIcon />} label={facts('method')}>
              <span className="line-clamp-2">{method}</span>
            </ListCardFact>
          )}
          {tender.budget === null ? null : (
            <ListCardFact icon={<BanknoteIcon />} label={facts('budget')}>
              <span className="font-medium tabular-nums">{budgetText(tender.budget)}</span>
            </ListCardFact>
          )}
          {tender.projectAmount === null ? null : (
            <ListCardFact icon={<LandmarkIcon />} label={facts('financing')}>
              <span className="font-medium tabular-nums">
                {formatMoney(tender.projectAmount, locale)}
              </span>
            </ListCardFact>
          )}
        </>
      }
      status={
        tender.kind === 'current' ? (
          <StageBadge stage={tender.stage} />
        ) : (
          <ForecastBadge kind={tender.kind} />
        )
      }
      aside={
        tender.deadline === null ? (
          <span>{tender.kind === 'current' ? facts('noDeadline') : forecast('notOpen')}</span>
        ) : (
          <>
            <span className="flex flex-col gap-0.5 @2xl/list-card:items-end">
              <span className="text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
                {t('deadline')}
              </span>
              <span className="text-foreground text-[0.8125rem] font-semibold">
                {formatCalendarDate(tender.deadline.date, locale)}
              </span>
            </span>
            {tender.stage === 'open' ? <TenderCountdown deadline={tender.deadline.at} /> : null}
          </>
        )
      }
    />
  );
}
