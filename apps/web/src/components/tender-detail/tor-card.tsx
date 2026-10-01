import type { TorInfo } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { ExternalLinkIcon, MailIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ExternalLink, hostOf } from '@/components/common/external-link';

/**
 * How to obtain the Terms of Reference, strongest first: a published link, the
 * bank's own notice page (a ToR tab), an address to request it from, or only
 * a mention. Placed above the contacts: knowing what the work is comes before
 * knowing whom to ask.
 */
export function TorDetails({ tor, title }: { tor: TorInfo; title: string }) {
  const t = useTranslations('webTenders.tor');
  const enums = useTranslations('enums');
  const common = useTranslations('common.a11y');
  const request = (email: string) =>
    `mailto:${email}?subject=${encodeURIComponent(t('mailSubject', { title }))}`;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-heading text-sm font-semibold">{t('title')}</h3>
      {tor.state === 'link' ? (
        <div className="flex flex-col gap-3 text-sm">
          {tor.links
            .filter((link) => link.kind === 'tor')
            .slice(0, 1)
            .map((link) => (
              <Button key={link.url} asChild variant="outline" className="w-fit max-sm:h-11">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={link.context ?? undefined}
                >
                  <ExternalLinkIcon aria-hidden="true" />
                  {t('open')}
                  <span className="sr-only"> {common('newTab')}</span>
                </a>
              </Button>
            ))}
          <p className="text-muted-foreground text-xs">{t('fromNotice')}</p>
          {tor.email === null ? null : (
            <p className="text-xs">
              {t('alsoEmail', { email: tor.email })}{' '}
              <a href={request(tor.email)} className="text-link font-semibold hover:underline">
                {t('request')}
              </a>
            </p>
          )}
          {tor.links.some((link) => link.kind !== 'tor') ? (
            <div className="flex flex-col gap-1">
              <h4 className="text-muted-foreground text-xs font-semibold">{t('otherLinks')}</h4>
              <ul className="flex flex-col gap-1 text-xs">
                {tor.links
                  .filter((link) => link.kind !== 'tor')
                  .map((link) => (
                    <li key={link.url}>
                      <ExternalLink href={link.url}>
                        {enums(`noticeLinkKind.${link.kind}`)}
                        {hostOf(link.url) === null ? null : (
                          <span className="text-muted-foreground font-normal">
                            {' '}
                            · {hostOf(link.url)}
                          </span>
                        )}
                      </ExternalLink>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      {tor.state === 'email' ? (
        <div className="flex flex-col gap-3 text-sm">
          <Button asChild variant="outline" className="w-fit max-sm:h-11">
            <a href={request(tor.email)}>
              <MailIcon aria-hidden="true" />
              {t('request')}
            </a>
          </Button>
          <p className="text-muted-foreground text-xs">{t('requestHint', { email: tor.email })}</p>
        </div>
      ) : null}
      {tor.state === 'form' ? (
        <p className="text-muted-foreground text-sm">{t('fromForm')}</p>
      ) : null}
      {tor.state === 'mention' ? (
        <p className="text-muted-foreground text-sm">{t('mentionedOnly')}</p>
      ) : null}
      {tor.state === 'none' ? <p className="text-muted-foreground text-sm">{t('none')}</p> : null}
    </div>
  );
}
