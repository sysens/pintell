import type { ApplyChannel } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { ExternalLinkIcon, MailIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CopyValue } from './copy-value';

/**
 * How a vendor answers this opportunity, as its primary action. `portal`: the
 * bank's own system in a new tab, with the reference to look it up by when
 * the link opens only the portal. `email`: the address, selectable and
 * copyable, and a pre-addressed message. `none`: nothing to press.
 */
export function ApplyAction({ channel, title }: { channel: ApplyChannel; title: string }) {
  const t = useTranslations('webTenders.apply');
  const a11y = useTranslations('common.a11y');
  const copyLabels = (copy: string) => ({ copy, copied: t('copied'), failed: t('copyFailed') });
  if (channel.kind === 'none') {
    return null;
  }
  if (channel.kind === 'email') {
    const subject = encodeURIComponent(t('mailSubject', { title }));
    return (
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
        <Button asChild className="max-sm:h-11 max-sm:w-full">
          <a href={`mailto:${channel.email}?subject=${subject}`}>
            <MailIcon aria-hidden="true" />
            {t('email')}
          </a>
        </Button>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:justify-end">
          <span className="text-muted-foreground shrink-0">{t('emailLabel')}</span>
          <span className="text-heading min-w-0 font-semibold break-all select-all">
            {channel.email}
          </span>
          <CopyValue value={channel.email} labels={copyLabels(t('copyEmail'))} />
        </div>
      </div>
    );
  }
  const lookup = channel.reference ?? title;
  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:max-w-sm sm:items-end">
      <Button asChild className="max-sm:h-11 max-sm:w-full">
        <a href={channel.url} target="_blank" rel="noopener noreferrer">
          {t('portal')}
          <ExternalLinkIcon aria-hidden="true" />
          <span className="sr-only"> {a11y('newTab')}</span>
        </a>
      </Button>
      {channel.deepLink ? null : (
        <div className="flex flex-col gap-1.5 text-xs sm:items-end sm:text-right">
          <p className="text-muted-foreground">
            {channel.reference === null ? t('portalHintTitle') : t('portalHint')}
          </p>
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-heading line-clamp-2 min-w-0 font-semibold select-all">
              {lookup}
            </span>
            <CopyValue
              value={lookup}
              labels={copyLabels(channel.reference === null ? t('copyTitle') : t('copyReference'))}
            />
          </div>
        </div>
      )}
    </div>
  );
}
