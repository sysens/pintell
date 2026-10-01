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
import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

export interface Crumb {
  /** Locale-free address; the last crumb (the current page) has none. */
  href?: string;
  label: string;
}

export interface RecordFact {
  id: string;
  label: string;
  /** A small lucide icon before the label. */
  icon?: ReactNode;
  /** Null when the record does not hold it: the cell keeps its place with a dash. */
  value: ReactNode;
}

const FACT_COLUMNS: Readonly<Record<number, string>> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
  5: 'sm:grid-cols-3 lg:grid-cols-5',
  6: 'sm:grid-cols-3 xl:grid-cols-6',
};

/**
 * The facts a reader decides on, in the hairline grid the tender page uses
 * under its title. A fact the record lacks shows a dash rather than
 * disappearing, so the grid keeps its shape from record to record.
 */
export function RecordFacts({ label, facts }: { label: string; facts: readonly RecordFact[] }) {
  if (facts.length === 0) {
    return null;
  }
  return (
    <dl
      aria-label={label === '' ? undefined : label}
      className={cn(
        'bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border',
        FACT_COLUMNS[facts.length] ?? 'sm:grid-cols-3',
      )}
    >
      {facts.map((fact) => (
        <div key={fact.id} className="bg-card flex min-w-0 flex-col gap-1 px-3.5 py-3">
          <dt className="text-muted-foreground flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-[0.04em] uppercase [&>svg]:size-3.5 [&>svg]:shrink-0">
            {fact.icon}
            {fact.label}
          </dt>
          <dd className="text-heading text-[0.8125rem] leading-snug font-semibold break-words">
            {fact.value ?? <span className="text-muted-foreground font-normal">—</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface RecordHeaderProps {
  title: ReactNode;
  crumbs: readonly Crumb[];
  /** A short uppercase label above the title: the kind of record. */
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Badges and meta facts under the title (source, status, country). */
  meta?: ReactNode;
  /** One primary action at most; the rest outline or ghost. */
  actions?: ReactNode;
  /** A portrait or initials beside the title. */
  media?: ReactNode;
  /** The key facts grid under the title block. */
  facts?: readonly RecordFact[];
  /** Accessible name of the facts grid. */
  factsLabel?: string;
}

/**
 * The title block of company, team-lead, expert and project pages, in the
 * tender page's light style: breadcrumb from Home, eyebrow, title with badges,
 * the page's action, and the key facts grid, on the white band above the canvas.
 */
export function RecordHeader({
  title,
  crumbs,
  eyebrow,
  description,
  meta,
  actions,
  media,
  facts = [],
  factsLabel,
}: RecordHeaderProps) {
  const t = useTranslations('webTenders.detail');
  const common = useTranslations('common.nav');
  const trail: Crumb[] = [{ href: routes.home, label: t('breadcrumbHome') }, ...crumbs];
  return (
    <div className="bg-background border-b">
      <Container className="flex flex-col gap-5 py-6 lg:py-8">
        <PageHeader
          className="[&>div]:pb-0"
          eyebrow={eyebrow}
          title={
            media === undefined ? (
              title
            ) : (
              <span className="flex items-center gap-4">
                {media}
                <span className="min-w-0">{title}</span>
              </span>
            )
          }
          description={description}
          meta={meta}
          actions={actions}
          breadcrumb={
            <Breadcrumb aria-label={common('breadcrumbs')}>
              <BreadcrumbList>
                {trail.map((crumb, index) => (
                  <Fragment key={`${crumb.label}-${String(index)}`}>
                    {index > 0 ? <BreadcrumbSeparator /> : null}
                    <BreadcrumbItem className={crumb.href === undefined ? 'min-w-0' : undefined}>
                      {crumb.href === undefined ? (
                        <BreadcrumbPage className="line-clamp-1 max-w-[40ch]">
                          {crumb.label}
                        </BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink asChild>
                          <Link href={crumb.href}>{crumb.label}</Link>
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                  </Fragment>
                ))}
              </BreadcrumbList>
            </Breadcrumb>
          }
        />
        <RecordFacts label={factsLabel ?? ''} facts={facts} />
      </Container>
    </div>
  );
}
