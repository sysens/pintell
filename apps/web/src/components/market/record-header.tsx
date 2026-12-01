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
 * The stage's cells carry their values in the wide face, which needs room: at
 * most three to a row, two below lg, one on a narrow phone.
 */
const STAGE_COLUMNS: Readonly<Record<number, string>> = {
  2: 'min-[26rem]:grid-cols-2',
  3: 'min-[26rem]:grid-cols-2 lg:grid-cols-3',
  4: 'min-[26rem]:grid-cols-2 xl:grid-cols-4',
};

/** How a record's title block is drawn: on the white band, or on the black stage. */
export type RecordTone = 'light' | 'stage';

/**
 * The facts a reader decides on. `light`: the hairline grid the tender page
 * uses under its title. `stage`: ruled cells with corner ticks and the figures
 * in the wide face. A fact the record lacks shows a dash rather than
 * disappearing, so the grid keeps its shape from record to record.
 */
export function RecordFacts({
  label,
  facts,
  tone = 'light',
}: {
  label: string;
  facts: readonly RecordFact[];
  tone?: RecordTone;
}) {
  if (facts.length === 0) {
    return null;
  }
  const columns = FACT_COLUMNS[facts.length] ?? 'sm:grid-cols-3';
  if (tone === 'stage') {
    const stageColumns = STAGE_COLUMNS[facts.length] ?? 'min-[26rem]:grid-cols-2 lg:grid-cols-3';
    return (
      <dl
        aria-label={label === '' ? undefined : label}
        className={cn('grid grid-cols-1', stageColumns)}
      >
        {facts.map((fact) => (
          // The value's size follows its own cell (a container), not the screen: a country, a
          // sum or a company name of any length fits, and a word longer than the cell breaks.
          <div
            key={fact.id}
            className="corner-ticks @container -mr-px -mb-px flex min-w-0 flex-col gap-3 p-4 sm:p-5"
          >
            <dt className="label-mono text-muted-foreground order-2">{fact.label}</dt>
            <dd className="text-display text-heading order-1 text-[length:clamp(1.125rem,8cqi,2.5rem)] leading-[1.05] break-words tabular-nums">
              {fact.value ?? <span className="text-muted-foreground">—</span>}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl
      aria-label={label === '' ? undefined : label}
      className={cn('bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border', columns)}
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
  /**
   * `light` (default): the white band. `stage`: the black stage of the public
   * style, the title in wide capitals and the facts in ticked cells, followed
   * by the glow into the page; for records whose names are short (people).
   */
  tone?: RecordTone;
  /**
   * On the stage, whether the title takes the wide capitals (default) or
   * keeps Inter: false for names that run long (companies, projects).
   */
  capitals?: boolean;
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
  tone = 'light',
  capitals = true,
}: RecordHeaderProps) {
  const stage = tone === 'stage';
  const t = useTranslations('webTenders.detail');
  const common = useTranslations('common.nav');
  const trail: Crumb[] = [{ href: routes.home, label: t('breadcrumbHome') }, ...crumbs];
  return (
    <>
      <div
        className={
          stage
            ? 'dark text-foreground relative isolate overflow-hidden bg-black'
            : 'bg-background border-b'
        }
      >
        <Container
          className={cn('flex flex-col gap-5 py-6 lg:py-8', stage && 'gap-8 pt-10 lg:pt-14')}
        >
          <PageHeader
            // A record's own name, often long, keeps Inter rather than the wide capitals of list
            // titles; on the stage (people's names, short) it takes the capitals.
            data-record={stage && capitals ? undefined : ''}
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
          <RecordFacts label={factsLabel ?? ''} facts={facts} tone={tone} />
        </Container>
      </div>
      {stage ? <div aria-hidden="true" className="glow-dawn relative -mt-px h-32 sm:h-44" /> : null}
    </>
  );
}
