import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export interface ListCardProps extends Omit<ComponentProps<'article'>, 'title'> {
  /** Left block: an organisation logo or `ListCardInitials`. */
  media?: ReactNode;
  /** A short line above the title: source, reference, notice type. */
  eyebrow?: ReactNode;
  /** The title, usually the app's link to the detail page; the link covers the whole card. */
  title: ReactNode;
  /** Heading level of the title within the page outline. */
  headingLevel?: 2 | 3 | 4;
  /** Meta rows under the title, typically `ListCardMeta` items. */
  meta?: ReactNode;
  /** Short excerpt or tags below the meta rows. */
  footer?: ReactNode;
  /** Middle column: `ListCardFact` items (budget, sector, country), rendered in a `<dl>`. */
  details?: ReactNode;
  /** Right column, top: the stage badge. */
  status?: ReactNode;
  /** Right column, below the status: deadline, countdown. */
  aside?: ReactNode;
  /**
   * `card`: a free-standing bordered card. `row`: a borderless row for a list
   * that draws its own frame and dividers (the data-grid look).
   */
  variant?: 'card' | 'row';
}

const HEADING_TAGS = { 2: 'h2', 3: 'h3', 4: 'h4' } as const;

/*
 * The columns follow the width the card actually has (a container query), not
 * the window: beside a facet sidebar a 1280px window leaves the list ~940px.
 * Below 42rem everything stacks; from 42rem the status column moves right; from
 * 56rem the facts get their own column, aligned with `ListCardHeader`.
 */
const LAYOUT = [
  'grid gap-x-6 gap-y-3',
  "[grid-template-areas:'identity'_'details'_'status']",
  "@2xl/list-card:grid-cols-[minmax(0,1fr)_11rem] @2xl/list-card:[grid-template-areas:'identity_status'_'details_status']",
  "@4xl/list-card:grid-cols-[minmax(0,1fr)_15rem_11rem] @4xl/list-card:[grid-template-areas:'identity_details_status']",
].join(' ');

const HEADER_COLUMNS = 'grid-cols-[minmax(0,1fr)_15rem_11rem] gap-x-6';

/**
 * One result row of a list page, in the DevelopmentAid tender-list layout:
 * identity (logo, title, meta), a facts column and a stage column. Every
 * region is a slot, so the same card serves tenders, awards and companies.
 * The title link is stretched over the card, so the whole row is one target;
 * put no other interactive content inside.
 */
export function ListCard({
  media,
  eyebrow,
  title,
  headingLevel = 3,
  meta,
  footer,
  details,
  status,
  aside,
  variant = 'card',
  className,
  ...props
}: ListCardProps) {
  const Heading = HEADING_TAGS[headingLevel];
  return (
    <article
      data-slot="list-card"
      data-variant={variant}
      className={cn(
        'group/list-card text-card-foreground @container/list-card relative transition-[background-color,border-color,box-shadow] duration-150 ease-out',
        'has-[[data-slot=list-card-title]_a:focus-visible]:ring-ring has-[[data-slot=list-card-title]_a:focus-visible]:ring-2',
        variant === 'card'
          ? 'bg-card hover:border-border-strong hover:shadow-card rounded-lg border shadow-xs'
          : 'hover:bg-accent/45 has-[[data-slot=list-card-title]_a:focus-visible]:ring-inset',
        className,
      )}
      {...props}
    >
      <div className={cn(LAYOUT, 'p-4')}>
        <div className="flex min-w-0 gap-3 [grid-area:identity]">
          {media ? <div className="shrink-0">{media}</div> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {eyebrow ? (
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                {eyebrow}
              </div>
            ) : null}
            <Heading
              data-slot="list-card-title"
              className="text-heading group-hover/list-card:text-link text-[0.9375rem] leading-snug font-semibold [&_a]:outline-none [&_a]:after:absolute [&_a]:after:inset-0 [&_a]:after:rounded-[inherit] [&_a]:after:content-[''] [&_a:hover]:underline [&_a:hover]:underline-offset-2"
            >
              {title}
            </Heading>
            {meta ? (
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs">
                {meta}
              </div>
            ) : null}
            {footer ? <div className="text-foreground pt-1 text-sm">{footer}</div> : null}
          </div>
        </div>
        {details ? (
          <dl
            className={cn(
              'grid grid-cols-2 content-start gap-x-4 gap-y-1.5 text-[0.8125rem] [grid-area:details] @4xl/list-card:grid-cols-1',
              media ? '@2xl/list-card:pl-13 @4xl/list-card:pl-0' : undefined,
            )}
          >
            {details}
          </dl>
        ) : null}
        {status || aside ? (
          <div className="flex flex-row flex-wrap items-center justify-between gap-2 border-t border-dashed pt-3 [grid-area:status] @2xl/list-card:flex-col @2xl/list-card:flex-nowrap @2xl/list-card:items-end @2xl/list-card:justify-start @2xl/list-card:border-t-0 @2xl/list-card:pt-0 @2xl/list-card:text-right">
            {status}
            {aside ? (
              <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs @2xl/list-card:flex-col @2xl/list-card:items-end @2xl/list-card:gap-1.5">
                {aside}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export interface ListCardHeaderProps extends ComponentProps<'div'> {
  identity: ReactNode;
  details?: ReactNode;
  status?: ReactNode;
}

/**
 * Column captions above a list of `ListCard` rows, shown once the rows have
 * their three columns. Decorative for assistive technology: every row names
 * its own facts.
 */
export function ListCardHeader({
  identity,
  details,
  status,
  className,
  ...props
}: ListCardHeaderProps) {
  return (
    <div
      data-slot="list-card-header"
      aria-hidden="true"
      className="@container/list-card"
      {...props}
    >
      <div
        className={cn(
          'text-muted-foreground hidden px-4 py-2 text-[0.6875rem] font-semibold tracking-[0.04em] uppercase @4xl/list-card:grid',
          HEADER_COLUMNS,
          className,
        )}
      >
        <span>{identity}</span>
        <span>{details}</span>
        <span className="text-right">{status}</span>
      </div>
    </div>
  );
}

export interface ListCardFactProps extends ComponentProps<'div'> {
  icon?: ReactNode;
  /** Names the fact for assistive technology; visible only when `showLabel` is set. */
  label: string;
  showLabel?: boolean;
}

/** One fact in the ListCard details column: icon, (hidden) label and value. */
export function ListCardFact({
  icon,
  label,
  showLabel = false,
  children,
  className,
  ...props
}: ListCardFactProps) {
  return (
    <div
      data-slot="list-card-fact"
      className={cn(
        '[&>svg]:text-muted-foreground flex min-w-0 items-start gap-2 [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {icon}
      <dt className={showLabel ? 'text-muted-foreground shrink-0' : 'sr-only'}>{label}</dt>
      <dd className="text-foreground min-w-0 break-words">{children}</dd>
    </div>
  );
}

export interface ListCardInitialsProps extends ComponentProps<'div'> {
  /** One to three letters derived from the organisation name. */
  initials: string;
}

/** Fallback logo block: initials on the subtle band colour. Decorative; the title names the item. */
export function ListCardInitials({ initials, className, ...props }: ListCardInitialsProps) {
  return (
    <div
      data-slot="list-card-initials"
      aria-hidden="true"
      className={cn(
        'bg-subtle text-heading flex size-10 items-center justify-center rounded-md border text-xs font-bold uppercase',
        className,
      )}
      {...props}
    >
      {initials.slice(0, 3)}
    </div>
  );
}

export interface ListCardMetaProps extends ComponentProps<'span'> {
  icon?: ReactNode;
  /** Optional visible label before the value, e.g. "Deadline". */
  label?: ReactNode;
}

/** One meta fact under a ListCard title: icon, optional label, value. */
export function ListCardMeta({ icon, label, children, className, ...props }: ListCardMetaProps) {
  return (
    <span
      data-slot="list-card-meta"
      className={cn(
        '[&>svg]:text-muted-foreground inline-flex min-w-0 items-center gap-1.5 [&>svg]:size-3.5 [&>svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {icon}
      {label ? <span className="text-foreground font-semibold">{label}</span> : null}
      <span className="min-w-0">{children}</span>
    </span>
  );
}
