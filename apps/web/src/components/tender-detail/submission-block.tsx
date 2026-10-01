import type { ContactPerson } from '@pintell/contracts';
import { cn, KeyValueList, type KeyValueItem } from '@pintell/ui';
import { MailIcon, MapPinIcon, PhoneIcon, SendIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { ExternalLink } from '@/components/common/external-link';
import { formatCalendarDate } from '@/lib/format/dates';
import { countryList } from '@/lib/i18n/upstream';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { hasContact, type SubmissionView } from '@/lib/tenders/opportunity-view';

import { OpportunityBlock } from './opportunity-block';
import { TenderTimeline } from './tender-timeline';

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/** The person the bank names for correspondence, set apart as the one to write to. */
function WriteTo({ contact, subject }: { contact: ContactPerson; subject: string }) {
  const t = useTranslations('webTenders.submission');
  const contacts = useTranslations('webTenders.contacts');
  const mailto = (address: string) => `mailto:${address}?subject=${encodeURIComponent(subject)}`;
  const roleLine = [contact.role, contact.organization].filter((part) => part !== null).join(' · ');
  return (
    <section
      aria-labelledby="submission-write-to"
      className="border-border-strong bg-subtle flex flex-col gap-2 self-start rounded-lg border p-4 text-sm"
    >
      <h3
        id="submission-write-to"
        className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.04em] uppercase"
      >
        {t('writeTo')}
      </h3>
      <div className="flex flex-col">
        <p className="text-heading font-semibold">{contact.name ?? contacts('unnamed')}</p>
        {roleLine === '' ? null : (
          // Some forms run on into the next field; the full text stays in the title.
          <p className="text-muted-foreground line-clamp-3" title={roleLine}>
            {roleLine}
          </p>
        )}
      </div>
      <ul className="flex flex-col gap-1.5">
        {contact.emails.map((email) => (
          <li key={email} className="flex items-center gap-2">
            <MailIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
            <span className="sr-only">{contacts('email')}: </span>
            <a href={mailto(email)} className="text-link font-semibold break-all hover:underline">
              {email}
            </a>
          </li>
        ))}
        {contact.phones.map((phone) => (
          <li key={phone} className="flex items-center gap-2">
            <PhoneIcon aria-hidden="true" className="text-muted-foreground size-3.5 shrink-0" />
            <span className="sr-only">{contacts('phone')}: </span>
            <a href={telHref(phone)} className="text-link hover:underline">
              {phone}
            </a>
          </li>
        ))}
        {contact.address === null ? null : (
          <li className="text-muted-foreground flex gap-2 text-xs">
            <MapPinIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span className="sr-only">{contacts('address')}: </span>
            {contact.address}
          </li>
        )}
      </ul>
      {contact.ccEmails.length === 0 ? null : (
        <p className="text-xs">
          <span className="text-muted-foreground">{t('copyTo')}: </span>
          {contact.ccEmails.join(', ')}
        </p>
      )}
      <p className="text-muted-foreground border-t border-dashed pt-2 text-xs">
        {t('writeToHint')}
      </p>
    </section>
  );
}

/**
 * How and by when a proposal reaches the bank: the timeline with the
 * questions deadline, the person to write to, the channel, format, language
 * and validity, and who may take part.
 */
export function SubmissionBlock({
  view,
  tenderTitle,
  viewer,
}: {
  view: SubmissionView;
  /** For the subject line of an e-mail to the contact. */
  tenderTitle: string;
  viewer: DetailViewer;
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.submission');
  const sections = useTranslations('webTenders.sections');
  const contacts = useTranslations('webTenders.contacts');
  const opportunity = view.opportunity;
  const submission = opportunity?.submission ?? null;
  const channel = opportunity?.applyChannel ?? null;
  const eligibility = opportunity?.eligibility ?? null;
  const openToAll = eligibility?.openToNonMemberCountries ?? null;
  const date = (value: string | null | undefined) =>
    value === null || value === undefined ? null : formatCalendarDate(value, locale);
  const items: KeyValueItem[] = [
    {
      id: 'channel',
      label: t('channel'),
      value:
        channel === null || channel.kind === 'none' ? null : channel.kind === 'portal' ? (
          <ExternalLink href={channel.url}>{t('channelPortal')}</ExternalLink>
        ) : (
          <a href={`mailto:${channel.email}`} className="text-link break-all hover:underline">
            {channel.email}
          </a>
        ),
    },
    { id: 'format', label: t('format'), value: submission?.format ?? null },
    { id: 'language', label: t('language'), value: submission?.language ?? null },
    {
      id: 'questions',
      label: t('clarificationDeadline'),
      value: date(submission?.clarificationDeadline),
    },
    { id: 'validity', label: t('proposalValidity'), value: date(submission?.proposalValidity) },
    {
      id: 'members',
      label: t('eligibility'),
      value: openToAll === null ? null : t(openToAll ? 'nonMembersOpen' : 'nonMembersClosed'),
    },
    { id: 'personnel', label: t('personnel'), value: eligibility?.personnelCountries ?? null },
    {
      id: 'nationals',
      label: t('nationals'),
      value:
        eligibility === null || eligibility.nationalCountries.length === 0
          ? null
          : countryList(locale, eligibility.nationalCountries),
    },
  ];
  const contact = submission?.contact ?? null;
  const facts = items.filter((item) => item.value !== null);
  return (
    <OpportunityBlock
      id="submission"
      viewer={viewer}
      title={sections('submission')}
      icon={<SendIcon aria-hidden="true" />}
      panelClassName="flex flex-col gap-5"
    >
      {view.timeline === null ? null : <TenderTimeline view={view.timeline} />}
      {facts.length === 0 && !hasContact(contact) ? null : (
        <div
          className={cn(
            'grid gap-5 md:grid-cols-2 md:gap-8',
            view.timeline !== null && 'border-t border-dashed pt-5',
          )}
        >
          {hasContact(contact) ? (
            <WriteTo contact={contact} subject={contacts('mailSubject', { title: tenderTitle })} />
          ) : null}
          <KeyValueList items={facts} layout="rows" />
        </div>
      )}
    </OpportunityBlock>
  );
}
