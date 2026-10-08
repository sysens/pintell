import type { ApplyChannel } from '@pintell/contracts';
import { Button, ButtonGroup } from '@pintell/ui';
import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

type PortalChannel = Extract<ApplyChannel, { kind: 'portal' }>;

/**
 * The bank's own pages for this tender, joined into one control: its notice
 * (or, when the bank gives no link to the notice itself, its list of notices)
 * and the source page. Without a portal channel only the source page is shown.
 */
export function NoticeLinks({
  channel,
  sourceUrl,
  host,
}: {
  channel: PortalChannel | null;
  sourceUrl: string | null;
  host: string | null;
}) {
  const t = useTranslations('webTenders.apply');
  const detail = useTranslations('webTenders.detail');
  const common = useTranslations('common');
  const external = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label}
      <ExternalLinkIcon aria-hidden="true" />
      <span className="sr-only"> {common('a11y.newTab')}</span>
    </a>
  );
  if (channel === null) {
    return sourceUrl === null ? null : (
      <Button asChild variant="ghost" className="text-link max-sm:h-11">
        {external(
          sourceUrl,
          host === null ? common('action.openSource') : detail('openSource', { host }),
        )}
      </Button>
    );
  }
  return (
    <ButtonGroup aria-label={t('groupLabel')} className="max-sm:w-full">
      <Button asChild variant="outline" className="max-sm:h-11 max-sm:flex-1">
        {external(channel.url, channel.deepLink ? t('portal') : t('portalList'))}
      </Button>
      {sourceUrl === null ? null : (
        <Button asChild variant="outline" className="max-sm:h-11 max-sm:flex-1">
          {external(sourceUrl, host ?? common('action.openSource'))}
        </Button>
      )}
    </ButtonGroup>
  );
}

/**
 * What to look for when the portal link opens a list and not the notice: the
 * name (or other text) the bank's list shows it under, selectable. Nothing when
 * the link opens the notice itself.
 */
export function PortalHint({ channel, title }: { channel: PortalChannel; title: string }) {
  const t = useTranslations('webTenders.apply');
  if (channel.deepLink) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1.5 text-xs sm:items-end sm:text-right print:hidden">
      <p className="text-muted-foreground">
        {channel.reference === null ? t('portalHintTitle') : t('portalHint')}
      </p>
      <span className="text-heading min-w-0 font-semibold break-words select-all">
        {channel.reference ?? title}
      </span>
    </div>
  );
}
