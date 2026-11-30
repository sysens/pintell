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
import { useTenderFacts } from './tender-facts';
import { TenderLedgerRow } from './tender-ledger-row';
import { useBudgetText } from './use-budget-text';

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
 * Inside a result list (`row`) the same facts take the ledger layout.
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
  const { project, firstCountry, location, category, sectors, method } = useTenderFacts(tender);
  if (variant === 'row') {
    return <TenderLedgerRow tender={tender} headingLevel={headingLevel} />;
  }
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
              icon={<CountryFlag code={firstCountry === null ? null : countryIso2(firstCountry)} />}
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
