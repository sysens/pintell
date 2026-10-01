'use client';

import type { AuditActorKind, AuditEntry } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowUpRightIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ToneBadge, type Tone } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';
import type { NavAccess } from '@/lib/nav/filter';

import { resourceHref, type AuditFilters } from './audit-filters';
import { ChangesSheet } from './changes-viewer';
import { CopyButton } from './copy-button';

const ACTOR_TONE: Readonly<Record<AuditActorKind, Tone>> = {
  user: 'info',
  system: 'neutral',
  webhook: 'warning',
};

/** A recorded value that, clicked, narrows the log to entries sharing it. */
function FilterValue({
  value,
  onApply,
  mono = true,
  className,
}: {
  value: string;
  onApply: () => void;
  mono?: boolean;
  className?: string;
}) {
  const t = useTranslations('consoleAudit.list');
  return (
    <button
      type="button"
      title={t('filterBy', { value })}
      aria-label={t('filterBy', { value })}
      className={cn(
        'text-foreground focus-visible:ring-ring rounded-sm text-left break-all underline-offset-4 outline-none hover:underline focus-visible:ring-2',
        mono && 'font-mono text-xs',
        className,
      )}
      onClick={onApply}
    >
      {value}
    </button>
  );
}

/** Opens the console page of a recorded resource. */
function OpenLink({ href, value }: { href: string; value: string }) {
  const t = useTranslations('consoleAudit.list');
  return (
    <Link
      href={href}
      aria-label={t('open', { value })}
      title={t('open', { value })}
      className="text-muted-foreground hover:text-foreground inline-flex shrink-0 rounded-sm"
    >
      <ArrowUpRightIcon className="size-4" aria-hidden="true" />
    </Link>
  );
}

export interface AuditColumnOptions {
  format: Formatters;
  /** The clock of the loaded data, for "5 minutes ago". */
  now: number;
  access: NavAccess;
  onFilter: (filters: AuditFilters) => void;
}

/** Columns of the audit log; actor, action, resource and organization values filter on click. */
export function useAuditColumns({
  format,
  now,
  access,
  onFilter,
}: AuditColumnOptions): ColumnDef<AuditEntry>[] {
  const t = useTranslations('consoleAudit');
  const tValue = useTranslations('consoleLayout.value');

  return useMemo<ColumnDef<AuditEntry>[]>(() => {
    const empty = <span className="text-muted-foreground">{tValue('empty')}</span>;
    return [
      {
        id: 'time',
        header: t('list.time'),
        cell: ({ row }) => (
          <div className="flex flex-col whitespace-nowrap">
            <time dateTime={row.original.at}>{format.dateTime(row.original.at)}</time>
            <span className="text-muted-foreground text-xs">
              {format.relative(row.original.at, now)}
            </span>
          </div>
        ),
      },
      {
        id: 'actor',
        header: t('list.actor'),
        cell: ({ row }) => {
          const { kind, id, name } = row.original.actor;
          return (
            <div className="flex max-w-56 min-w-36 flex-col items-start gap-0.5">
              <ToneBadge tone={ACTOR_TONE[kind]}>{t(`actorKind.${kind}`)}</ToneBadge>
              {name === null ? null : <span className="text-sm break-words">{name}</span>}
              {id === null ? null : (
                <FilterValue
                  value={id}
                  onApply={() => {
                    onFilter({ actorId: id });
                  }}
                />
              )}
              {name === null && id === null && kind === 'user' ? (
                <span className="text-muted-foreground text-xs">{t('list.unknownActor')}</span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'action',
        header: t('list.action'),
        cell: ({ row }) => (
          <FilterValue
            value={row.original.action}
            className="whitespace-nowrap"
            onApply={() => {
              onFilter({ action: row.original.action });
            }}
          />
        ),
      },
      {
        id: 'resource',
        header: t('list.resource'),
        cell: ({ row }) => {
          const { resourceType, resourceId } = row.original;
          const href = resourceHref(resourceType, resourceId, access);
          return (
            <div className="flex max-w-60 min-w-32 flex-col items-start gap-0.5">
              <FilterValue
                value={resourceType}
                mono={false}
                className="text-sm font-semibold"
                onApply={() => {
                  onFilter({ resourceType });
                }}
              />
              {resourceId === null ? null : (
                <span className="flex items-center gap-1">
                  <FilterValue
                    value={resourceId}
                    onApply={() => {
                      onFilter({ resourceType, resourceId });
                    }}
                  />
                  {href === null ? null : <OpenLink href={href} value={resourceId} />}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'organization',
        header: t('list.organization'),
        cell: ({ row }) => {
          const { organizationId } = row.original;
          if (organizationId === null) {
            return empty;
          }
          const href = resourceHref('organization', organizationId, access);
          return (
            <span className="flex max-w-48 items-center gap-1">
              <FilterValue
                value={organizationId}
                onApply={() => {
                  onFilter({ organizationId });
                }}
              />
              {href === null ? null : <OpenLink href={href} value={organizationId} />}
            </span>
          );
        },
      },
      {
        id: 'request',
        header: t('list.request'),
        cell: ({ row }) => {
          const { requestId } = row.original;
          if (requestId === null) {
            return empty;
          }
          return (
            <span className="flex items-center gap-1">
              <code className="max-w-28 truncate font-mono text-xs" title={requestId}>
                {requestId}
              </code>
              <CopyButton text={requestId} label={t('copy.requestId')} />
            </span>
          );
        },
      },
      {
        id: 'changes',
        header: t('list.changes'),
        cell: ({ row }) =>
          row.original.changes === null ? (
            empty
          ) : (
            <ChangesSheet
              changes={row.original.changes}
              action={row.original.action}
              time={format.dateTime(row.original.at)}
            />
          ),
      },
    ];
  }, [t, tValue, format, now, access, onFilter]);
}
