import { buildUrl } from '@pintell/api-client';
import {
  API_ROUTES,
  isSyncedSource,
  type NoticeSource,
  type SyncedSource,
} from '@pintell/contracts';
import { Avatar, AvatarFallback, AvatarImage, cn } from '@pintell/ui';
import { LandmarkIcon } from 'lucide-react';

import { clientEnv } from '@/env/client';
import { funderInitials } from '@/lib/tenders/funder-name';

/** The bank's abbreviation, shown while its logo loads and whenever none is stored. */
const ABBREVIATIONS: Readonly<Record<SyncedSource, string>> = {
  worldbank: 'WB',
  adb: 'ADB',
  ebrd: 'EBRD',
  aiib: 'AIIB',
  ungm: 'UNGM',
  isdb: 'IsDB',
  afdb: 'AfDB',
  ec: 'EC',
  ted: 'TED',
  iadb: 'IDB',
  grantsgov: 'GG',
};

const SIZES = {
  /** The logo slot of a result row or a bank card. */
  row: { tile: 'size-10 rounded-md text-[0.6875rem]', image: 'p-1' },
  /** In place of an icon inside a badge. */
  badge: { tile: 'size-5 rounded-sm text-[0.4375rem]', image: 'p-px' },
} as const;

/** The bank's logo as the API serves it from our storage, refreshed weekly from the bank's site. */
export function sourceLogoUrl(source: SyncedSource): string {
  return buildUrl(clientEnv.NEXT_PUBLIC_API_URL, API_ROUTES.sources.logo(source));
}

/**
 * The funder as a square tile: a synced bank's own logo in its original
 * colours on white, inside a hairline border, or its abbreviation while the
 * logo loads and when there is none. A funder Pintell does not sync has no
 * logo to ask for, so its tile carries the initials of `funderName`, or a
 * generic institution icon. Decorative: the funder is always named beside it.
 */
export function FunderMark({
  source,
  funderName = null,
  size = 'row',
}: {
  source: NoticeSource;
  /** The operator-given name of an `other` funder. */
  funderName?: string | null;
  size?: keyof typeof SIZES;
}) {
  const synced = isSyncedSource(source) ? source : null;
  const initials = synced === null && funderName !== null ? funderInitials(funderName) : null;
  return (
    <Avatar aria-hidden="true" className={cn('border bg-white', SIZES[size].tile)}>
      {synced === null ? null : (
        <AvatarImage
          src={sourceLogoUrl(synced)}
          alt=""
          className={cn('object-contain', SIZES[size].image)}
        />
      )}
      <AvatarFallback className="bg-subtle text-heading rounded-none text-[length:inherit] font-bold tracking-wide">
        {synced === null
          ? (initials ?? <LandmarkIcon className="size-1/2" />)
          : ABBREVIATIONS[synced]}
      </AvatarFallback>
    </Avatar>
  );
}
