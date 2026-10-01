import type { TenderDetail } from '@pintell/contracts';
import {
  Alert,
  AlertDescription,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  PageHeader,
} from '@pintell/ui';
import { ExternalLinkIcon, FileCheck2Icon, TelescopeIcon, UserCheckIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { hostOf } from '@/components/common/external-link';
import { Container } from '@/components/layout/container';
import { ForecastBadge } from '@/components/tenders/forecast-badge';
import { FunderMark } from '@/components/tenders/funder-mark';
import { StageBadge } from '@/components/tenders/stage-badge';
import { TenderCountdown } from '@/components/tenders/tender-countdown';
import { Link } from '@/i18n/navigation';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { funderLabel } from '@/lib/tenders/funder-name';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { routes } from '@/lib/routes';
import { titleSizeClass } from '@/lib/tenders/title-scale';

import { ApplyAction } from './apply-action';
import { KeyFacts } from './key-facts';
import { ShareActions } from './share-actions';

/**
 * The title block of the opportunity page: breadcrumb, notice type, the
 * title, funder / provenance / stage / forecast / bidder badges with the
 * countdown, the way to respond (a forecast says plainly that there is none
 * yet), the eligibility check with Share, Print and the source link (absent
 * when a hand-entered notice has no published page), and the key facts.
 */
export function DetailHeader({ tender, viewer }: { tender: TenderDetail; viewer: DetailViewer }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.detail');
  const layout = useTranslations('webTenders.header');
  const forecast = useTranslations('webTenders.forecast');
  const tools = useTranslations('webTenders.tools');
  const common = useTranslations('common');
  const enums = useTranslations('enums');
  const funder = funderLabel(tender, (source) => enums(`source.${source}`));
  const host = tender.sourceUrl === null ? null : hostOf(tender.sourceUrl);
  const channel = tender.access === 'full' ? (tender.opportunity?.applyChannel ?? null) : null;
  const applies = channel !== null && channel.kind !== 'none';
  return (
    <div className="bg-background border-b">
      <Container className="flex flex-col gap-5 py-6 lg:py-8">
        <PageHeader
          className="[&>div]:pb-0"
          titleClassName={titleSizeClass(tender.title)}
          breadcrumb={
            <Breadcrumb aria-label={common('nav.breadcrumbs')}>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href={routes.home}>{t('breadcrumbHome')}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href={routes.tenders}>{t('breadcrumbTenders')}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="line-clamp-1 max-w-[40ch]">
                    {tender.title}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          }
          eyebrow={
            tender.noticeType === ''
              ? funder
              : upstreamLabel(locale, 'noticeType', tender.noticeType)
          }
          title={tender.title}
          meta={
            <>
              <Badge variant="outline" size="lg" radius="full" className="text-foreground">
                <FunderMark source={tender.source} funderName={tender.funderName} size="badge" />
                {funder}
              </Badge>
              {tender.provenance === 'manual' ? (
                <Badge
                  variant="outline"
                  size="lg"
                  radius="full"
                  className="text-foreground"
                  title={t('manualHint')}
                >
                  <UserCheckIcon aria-hidden="true" />
                  {enums('provenance.manual')}
                </Badge>
              ) : null}
              {tender.kind === 'current' ? (
                <StageBadge stage={tender.stage} />
              ) : (
                <ForecastBadge kind={tender.kind} />
              )}
              {tender.audience === null ? null : (
                <Badge variant="outline" size="lg" radius="full">
                  {enums(`audience.${tender.audience}`)}
                </Badge>
              )}
              {tender.stage === 'open' && tender.deadline !== null ? (
                <TenderCountdown deadline={tender.deadline.at} className="h-5.5" />
              ) : null}
              {tender.referenceNo === null ? null : (
                <span className="text-muted-foreground">
                  {layout('reference', { reference: tender.referenceNo })}
                </span>
              )}
              <span className="text-muted-foreground">{layout('noticeId', { id: tender.id })}</span>
            </>
          }
          actions={
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:items-end md:max-w-80 lg:max-w-sm">
              {channel === null ? null : <ApplyAction channel={channel} title={tender.title} />}
              <div className="flex flex-wrap items-center gap-2 sm:justify-end print:hidden">
                <Button
                  asChild
                  variant={applies ? 'outline' : 'default'}
                  size={applies ? 'sm' : undefined}
                  className="max-sm:h-11"
                >
                  <Link href={routes.tenderTool(tender.id, 'compliance')}>
                    <FileCheck2Icon aria-hidden="true" />
                    {tools('compliance')}
                  </Link>
                </Button>
                <ShareActions
                  title={tender.title}
                  labels={{
                    share: t('share'),
                    print: t('print'),
                    copied: t('copied'),
                    copyFailed: t('copyFailed'),
                  }}
                />
                {tender.sourceUrl === null ? null : (
                  <Button asChild variant="ghost" size="sm" className="text-link max-sm:h-11">
                    <a href={tender.sourceUrl} target="_blank" rel="noopener noreferrer">
                      {host === null ? common('action.openSource') : t('openSource', { host })}
                      <ExternalLinkIcon aria-hidden="true" />
                      <span className="sr-only"> {common('a11y.newTab')}</span>
                    </a>
                  </Button>
                )}
              </div>
            </div>
          }
        />
        {tender.kind === 'current' ? null : (
          <Alert variant="info" data-forecast={tender.kind}>
            <TelescopeIcon aria-hidden="true" />
            <AlertDescription className="text-foreground">{forecast(tender.kind)}</AlertDescription>
          </Alert>
        )}
        <KeyFacts tender={tender} viewer={viewer} />
      </Container>
    </div>
  );
}
