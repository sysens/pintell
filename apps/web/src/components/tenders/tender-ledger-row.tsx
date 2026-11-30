import type { TenderListItem, TenderStage } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { BanknoteIcon, FileTextIcon, GavelIcon, LandmarkIcon, TagIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { countryIso2 } from '@/lib/tenders/country-codes';
import { funderLabel } from '@/lib/tenders/funder-name';

import { CountryFlag } from './country-flag';
import { FunderMark } from './funder-mark';
import { useTenderFacts } from './tender-facts';
import { TenderCountdown } from './tender-countdown';
import { useBudgetText } from './use-budget-text';

/** Mark, tender, details and deadline once the list is wide enough; narrower, a row stacks. */
const COLUMNS = '@4xl:grid-cols-[2.5rem_minmax(0,1fr)_13rem_11.5rem]';

/** The stage is named in text; the square's colour only repeats it. */
const STAGE_MARKER: Readonly<Record<TenderStage, string>> = {
  open: 'bg-success',
  closed: 'bg-muted-foreground/50',
  awarded: 'bg-electric',
  information: 'bg-info',
};

/** The countdown as a mono line under the date, orange in its last day, instead of a pill. */
const COUNTDOWN =
  'h-auto gap-1 rounded-none border-0 bg-transparent p-0 font-mono text-[0.6875rem] tracking-[0.03em] uppercase data-[tone=closed]:text-muted-foreground data-[tone=closing-soon]:text-signal-foreground data-[tone=open]:text-muted-foreground [&_svg]:size-3';

function Slash({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('text-muted-foreground/50 shrink-0', className)}>
      /
    </span>
  );
}

/** One fact of the details column: named to screen readers, shown by its value and icon. */
function Fact({
  label,
  icon,
  className,
  children,
}: {
  label: string;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {icon}
      <dt className="sr-only">{label}</dt>
      <dd className={cn('min-w-0 truncate', className)}>{children}</dd>
    </div>
  );
}

const ICON = 'text-muted-foreground size-3.5 shrink-0';

/** The column titles above the rows; each cell also names itself to screen readers. */
export function TenderLedgerColumns() {
  const t = useTranslations('webTenders.columns');
  return (
    <div aria-hidden="true" className="border-heading @container border-b">
      <div
        className={cn(
          'label-mono text-muted-foreground hidden gap-x-5 px-4 py-2.5 @4xl:grid',
          COLUMNS,
        )}
      >
        <span className="col-start-2">{t('tender')}</span>
        <span>{t('details')}</span>
        <span className="text-right">{t('stage')}</span>
      </div>
    </div>
  );
}

/**
 * One tender as a ledger row: the bank's mark; the bank, notice type and
 * reference in mono above the title, the project, posting date and documents
 * in mono below it; one line each for country, category, method, sectors and
 * the budget (or the project's financing); the stage, deadline and live
 * countdown on the right. The same facts and wording as the standalone card.
 */
export function TenderLedgerRow({
  tender,
  headingLevel = 3,
}: {
  tender: TenderListItem;
  headingLevel?: 2 | 3;
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.row');
  const facts = useTranslations('webTenders.rowFacts');
  const enums = useTranslations('enums');
  const forecast = useTranslations('webTenders.forecast');
  const budgetText = useBudgetText();
  const { project, firstCountry, location, category, sectors, method } = useTenderFacts(tender);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="hover:bg-accent/30 @container transition-colors duration-150">
      <div
        className={cn(
          'grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 px-4 py-3.5 @4xl:gap-x-5',
          COLUMNS,
        )}
      >
        <FunderMark source={tender.source} funderName={tender.funderName} />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="label-mono text-muted-foreground flex flex-wrap items-center gap-x-2">
            <span className="text-heading">
              {funderLabel(tender, (source) => enums(`sourceShort.${source}`))}
            </span>
            <Slash />
            <span>
              {tender.noticeType === ''
                ? t('noticeFallback')
                : upstreamLabel(locale, 'noticeType', tender.noticeType)}
            </span>
            {tender.referenceNo === null ? null : (
              <>
                <Slash />
                <span>{t('reference', { reference: tender.referenceNo })}</span>
              </>
            )}
          </p>
          <Heading className="text-heading line-clamp-2 text-[0.9375rem] leading-snug font-semibold">
            <Link
              href={routes.tender(tender.id, tender.title)}
              className="focus-visible:ring-ring rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
            >
              {tender.title}
            </Link>
          </Heading>
          {project === null && tender.publishedOn === null && !tender.hasDocuments ? null : (
            <p className="label-mono text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 @4xl:flex-nowrap @4xl:overflow-hidden @4xl:whitespace-nowrap">
              {project === null ? null : (
                <span className="max-w-full min-w-12 truncate" title={project}>
                  <span className="sr-only">{facts('project')}: </span>
                  {project}
                </span>
              )}
              {tender.publishedOn === null ? null : (
                <>
                  {project === null ? null : <Slash className="@max-4xl:hidden" />}
                  <span className="min-w-0 @4xl:shrink-0">
                    {`${t('posted')}:`}
                    <span className="ml-1">{formatCalendarDate(tender.publishedOn, locale)}</span>
                  </span>
                </>
              )}
              {tender.hasDocuments ? (
                <>
                  {project === null && tender.publishedOn === null ? null : (
                    <Slash className="@max-4xl:hidden" />
                  )}
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <FileTextIcon aria-hidden="true" className="size-3" />
                    {t('documents')}
                  </span>
                </>
              ) : null}
            </p>
          )}
        </div>
        <dl className="col-start-2 flex min-w-0 flex-col gap-1 text-[0.8125rem] leading-5 @4xl:col-start-3 @4xl:row-start-1">
          {location === null ? null : (
            <Fact
              label={facts('country')}
              icon={
                <CountryFlag
                  code={firstCountry === null ? null : countryIso2(firstCountry)}
                  className="h-3 w-4"
                />
              }
              className="text-heading"
            >
              {location}
            </Fact>
          )}
          {category === null ? null : (
            <Fact label={facts('category')} className="label-mono text-muted-foreground">
              {category}
            </Fact>
          )}
          {method === null ? null : (
            <Fact
              label={facts('method')}
              icon={<GavelIcon aria-hidden="true" className={ICON} />}
              className="text-muted-foreground"
            >
              {method}
            </Fact>
          )}
          {sectors === null ? null : (
            <Fact
              label={facts('sectors')}
              icon={<TagIcon aria-hidden="true" className={ICON} />}
              className="text-muted-foreground"
            >
              {sectors}
            </Fact>
          )}
          {tender.budget !== null ? (
            <Fact
              label={facts('budget')}
              icon={<BanknoteIcon aria-hidden="true" className={ICON} />}
              className="text-heading font-semibold tabular-nums"
            >
              {budgetText(tender.budget)}
            </Fact>
          ) : tender.projectAmount !== null ? (
            <Fact
              label={facts('financing')}
              icon={<LandmarkIcon aria-hidden="true" className={ICON} />}
              className="text-heading font-semibold tabular-nums"
            >
              {formatMoney(tender.projectAmount, locale)}
            </Fact>
          ) : null}
        </dl>
        <div className="col-start-2 flex flex-wrap items-center gap-x-4 gap-y-1 @4xl:col-start-4 @4xl:row-start-1 @4xl:flex-col @4xl:items-end @4xl:gap-1.5 @4xl:text-right">
          {tender.kind === 'current' ? (
            <p className="label-mono text-heading inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn('size-2 shrink-0', STAGE_MARKER[tender.stage])}
              />
              {enums(`stage.${tender.stage}`)}
            </p>
          ) : (
            <p
              className="label-mono text-heading inline-flex items-center gap-2"
              title={enums(`opportunityKind.${tender.kind}`)}
            >
              <span
                aria-hidden="true"
                className="border-foreground size-2 shrink-0 border border-dashed"
              />
              {forecast('badge', { kind: enums(`opportunityKindShort.${tender.kind}`) })}
            </p>
          )}
          {tender.deadline === null ? (
            <p className="text-muted-foreground text-xs">
              {tender.kind === 'current' ? facts('noDeadline') : forecast('notOpen')}
            </p>
          ) : (
            <>
              <p className="text-heading text-sm font-semibold tabular-nums">
                <span className="sr-only">{t('deadline')}: </span>
                {formatCalendarDate(tender.deadline.date, locale)}
              </p>
              {tender.stage === 'open' ? (
                <TenderCountdown deadline={tender.deadline.at} className={COUNTDOWN} />
              ) : null}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
