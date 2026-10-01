import type { Contact, ContactGroup } from '@pintell/contracts';
import { Badge, type BadgeVariant } from '@pintell/ui';
import { ContactRoundIcon, MailIcon, MapPinIcon, PhoneIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { Link } from '@/i18n/navigation';
import { formatPercent } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { routes } from '@/lib/routes';

import { OpportunityBlock } from './opportunity-block';

/** Confidence bands: how likely an entry reaches the right person. */
function confidenceBand(confidence: number): {
  key: 'confidenceHigh' | 'confidenceMedium' | 'confidenceLow';
  variant: BadgeVariant;
} {
  if (confidence >= 0.8) {
    return { key: 'confidenceHigh', variant: 'open' };
  }
  if (confidence >= 0.5) {
    return { key: 'confidenceMedium', variant: 'closing-soon' };
  }
  return { key: 'confidenceLow', variant: 'closed' };
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

function ContactEntry({
  contact,
  subject,
  bank,
}: {
  contact: Contact;
  subject: string;
  bank: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.contacts');
  const enums = useTranslations('enums');
  const band = confidenceBand(contact.confidence);
  const mailto = (address: string) => `mailto:${address}?subject=${encodeURIComponent(subject)}`;
  const roleLine = [contact.role, contact.organization].filter((part) => part !== null).join(' · ');
  const place = [
    contact.address,
    contact.country === null ? null : upstreamLabel(locale, 'country', contact.country),
  ]
    .filter((part) => part !== null)
    .join(', ');
  return (
    <li className="flex flex-col gap-1.5 border-b border-dashed py-3.5 text-sm first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-heading font-semibold">{contact.name ?? t('unnamed')}</span>
        {contact.purpose === null ? null : (
          <Badge variant="info-light" radius="full">
            {enums(`contactPurpose.${contact.purpose}`)}
          </Badge>
        )}
        <Badge
          radius="full"
          variant={band.variant}
          title={t('confidenceHint', { percent: formatPercent(contact.confidence, locale) })}
        >
          {t(band.key)}
        </Badge>
      </div>
      {roleLine === '' ? null : <p className="text-muted-foreground">{roleLine}</p>}
      {contact.sameAsPrimary ? (
        <p className="text-muted-foreground text-xs">{t('samePerson')}</p>
      ) : null}
      {contact.email === null ? (
        bank ? (
          <p className="text-muted-foreground text-xs">{t('noEmail')}</p>
        ) : null
      ) : (
        <p className="flex flex-wrap items-center gap-2">
          <MailIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
          <span className="sr-only">{t('email')}: </span>
          <a
            href={mailto(contact.email)}
            title={contact.context ?? undefined}
            className="text-link break-all hover:underline"
          >
            {contact.email}
          </a>
          {bank && contact.emailSource !== null ? (
            <Badge variant={contact.emailSource === 'verified' ? 'open' : 'closing-soon'}>
              {enums(`emailSource.${contact.emailSource}`)}
            </Badge>
          ) : null}
        </p>
      )}
      {contact.alternateEmails.length === 0 ? null : (
        <p className="text-xs">
          <span className="text-muted-foreground">{t('alsoAt')}: </span>
          {contact.alternateEmails.map((address, index) => (
            <span key={address}>
              {index > 0 ? ', ' : null}
              <a href={mailto(address)} className="text-link break-all hover:underline">
                {address}
              </a>
            </span>
          ))}
        </p>
      )}
      {contact.phone === null ? null : (
        <p className="flex items-center gap-2">
          <PhoneIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
          <span className="sr-only">{t('phone')}: </span>
          <a href={telHref(contact.phone)} className="text-link hover:underline">
            {contact.phone}
          </a>
        </p>
      )}
      {place === '' ? null : (
        <p className="text-muted-foreground flex gap-2 text-xs">
          <MapPinIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span className="sr-only">{t('address')}: </span>
          {place}
        </p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {contact.teamLeadSlug === null ? null : (
          <Link
            href={routes.teamLead(contact.teamLeadSlug)}
            className="text-link font-semibold hover:underline"
          >
            {t('viewProfile')}
          </Link>
        )}
        {contact.links.map((link) => (
          <ExternalLink key={link.url} href={link.url}>
            {t('link')}
          </ExternalLink>
        ))}
        {contact.links.length === 0 && contact.website !== null ? (
          <ExternalLink href={contact.website}>{t('website')}</ExternalLink>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">
        {t('origin', { origin: enums(`contactOrigin.${contact.origin}`) })}
      </p>
    </li>
  );
}

/**
 * Contacts in three tiers, strongest first: the notice's own, the notice text,
 * the Bank team. The tiers arrive without empty ones and without a person
 * listed twice (`contactTiers`).
 */
export function ContactsCard({
  groups,
  title,
  viewer,
}: {
  groups: readonly ContactGroup[];
  /** The tender title, for the subject of an e-mail. */
  title: string;
  viewer: DetailViewer;
}) {
  const t = useTranslations('webTenders.contacts');
  const sections = useTranslations('webTenders.sections');
  const enums = useTranslations('enums');
  const subject = t('mailSubject', { title });
  return (
    <OpportunityBlock
      id="contacts"
      viewer={viewer}
      title={sections('contacts')}
      icon={<ContactRoundIcon aria-hidden="true" />}
    >
      <div className="flex flex-col gap-6">
        {groups.map((group) => (
          <section
            key={group.tier}
            aria-label={enums(`contactTier.${group.tier}`)}
            className="flex flex-col gap-2"
          >
            <h3 className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
              {enums(`contactTier.${group.tier}`)}
            </h3>
            {group.tier === 'body' ? (
              <p className="text-muted-foreground text-xs">{t('bodyHint')}</p>
            ) : null}
            {group.tier === 'bank' ? (
              <p className="text-muted-foreground text-xs">{t('bankHint')}</p>
            ) : null}
            <ul className={group.tier === 'bank' ? 'opacity-90' : undefined}>
              {group.contacts.map((contact, index) => (
                <ContactEntry
                  key={`${contact.email ?? contact.name ?? 'contact'}-${String(index)}`}
                  contact={contact}
                  subject={subject}
                  bank={group.tier === 'bank'}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </OpportunityBlock>
  );
}
