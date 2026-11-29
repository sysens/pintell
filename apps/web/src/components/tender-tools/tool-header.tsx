import type { TenderDetail } from '@pintell/contracts';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  cn,
  PageHeader,
} from '@pintell/ui';
import {
  ArrowLeftIcon,
  FileCheck2Icon,
  HandshakeIcon,
  MailIcon,
  TrophyIcon,
  UserSearchIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Container } from '@/components/layout/container';
import { StageBadge } from '@/components/tenders/stage-badge';
import { TenderCountdown } from '@/components/tenders/tender-countdown';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';
import { TENDER_TOOL_SEGMENTS, type TenderTool } from '@/lib/tenders/tender-slug';

const TOOLS: Readonly<
  Record<
    TenderTool,
    {
      key: 'compliance' | 'similarAwards' | 'experts' | 'torLetter' | 'partners';
      icon: LucideIcon;
    }
  >
> = {
  compliance: { key: 'compliance', icon: FileCheck2Icon },
  'similar-awards': { key: 'similarAwards', icon: TrophyIcon },
  experts: { key: 'experts', icon: UserSearchIcon },
  'tor-letter': { key: 'torLetter', icon: MailIcon },
  partners: { key: 'partners', icon: HandshakeIcon },
};

/**
 * The title block of a tender's member page: breadcrumb back to the tender,
 * the tool's name over the tender it works on, and the other tools as tabs.
 */
export function ToolHeader({ tender, tool }: { tender: TenderDetail; tool: TenderTool }) {
  const t = useTranslations('webTenders.tools');
  const nav = useTranslations('webTenders.detail');
  const common = useTranslations('common.nav');
  const tenderHref = routes.tender(tender.id, tender.title);
  return (
    <div className="bg-background border-b">
      <Container className="flex flex-col gap-4 pt-6">
        <PageHeader
          // A record's own name, often long: it keeps Inter rather than the wide capitals of list titles.
          data-record=""
          className="[&>div]:pb-0"
          breadcrumb={
            <Breadcrumb aria-label={common('breadcrumbs')}>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href={routes.tenders}>{nav('breadcrumbTenders')}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbLink asChild className="line-clamp-1 max-w-[40ch]">
                    <Link href={tenderHref}>{tender.title}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{t(TOOLS[tool].key)}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          }
          title={t(TOOLS[tool].key)}
          description={
            <Link
              href={tenderHref}
              className="text-foreground hover:text-link focus-visible:ring-ring inline-flex items-start gap-1.5 rounded-sm font-medium outline-none focus-visible:ring-2"
            >
              <ArrowLeftIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
              <span className="line-clamp-2">{tender.title}</span>
            </Link>
          }
          meta={
            <>
              <StageBadge stage={tender.stage} />
              {tender.stage === 'open' && tender.deadline !== null ? (
                <TenderCountdown deadline={tender.deadline.at} className="h-5.5" />
              ) : null}
            </>
          }
        />
        <nav aria-label={t('title')} className="-mx-4 sm:mx-0">
          <ul className="flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 sm:px-0">
            {TENDER_TOOL_SEGMENTS.map((segment) => {
              const Icon = TOOLS[segment].icon;
              const current = segment === tool;
              return (
                <li key={segment} className="shrink-0">
                  <Link
                    href={routes.tenderTool(tender.id, segment)}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'focus-visible:ring-ring flex h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-inset',
                      current
                        ? 'border-primary text-heading'
                        : 'text-muted-foreground hover:text-foreground hover:border-border-strong border-transparent',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    {t(TOOLS[segment].key)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </Container>
    </div>
  );
}
