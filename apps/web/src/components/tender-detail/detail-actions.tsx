import { Show } from '@clerk/nextjs';
import type { Contact, ContactGroup, TenderDetail } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Button } from '@pintell/ui';
import {
  ArrowRightIcon,
  HandshakeIcon,
  MailIcon,
  SearchIcon,
  SquareMousePointerIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { SaveSearchButton } from '@/components/alerts/save-search-button';
import { ClientMessages } from '@/components/member/client-messages';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';
import { similarTendersQuery } from '@/lib/tenders/detail-view';
import { tendersHref, toFacetParams } from '@/lib/tenders/filters';

import { PanelFrame } from './panel-frame';

/** The first contact with an address, from the strongest tier that has one. */
function primaryContact(
  groups: readonly ContactGroup[],
): { contact: Contact; email: string } | null {
  for (const group of groups) {
    for (const contact of group.contacts) {
      if (contact.email !== null) {
        return { contact, email: contact.email };
      }
    }
  }
  return null;
}

const actionClasses = 'w-full justify-start max-sm:h-11 [&>svg:last-child]:ml-auto';

/**
 * The aside's action panel: whom to write to first, the ToR request letter
 * and partner search, more tenders like this one, and — signed in — an alert
 * for new ones. The one primary action (the eligibility check) is in the title
 * block; everything here is secondary.
 */
export function DetailActions({ tender, locale }: { tender: TenderDetail; locale: Locale }) {
  const t = useTranslations('webTenders');
  const similar = similarTendersQuery(tender);
  const primary = tender.access === 'full' ? primaryContact(tender.contacts) : null;
  const subject = t('contacts.mailSubject', { title: tender.title });
  return (
    <PanelFrame
      title={t('aside.actions')}
      icon={<SquareMousePointerIcon aria-hidden="true" />}
      panelClassName="flex flex-col gap-4"
    >
      {primary === null ? null : (
        <div className="flex flex-col gap-2 border-b border-dashed pb-4">
          <p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
            {t('sections.contacts')}
          </p>
          <div className="flex min-w-0 flex-col">
            <p className="text-heading truncate text-sm font-semibold">
              {primary.contact.name ?? t('contacts.unnamed')}
            </p>
            {primary.contact.organization === null ? null : (
              <p className="text-muted-foreground line-clamp-2 text-xs">
                {primary.contact.organization}
              </p>
            )}
          </div>
          <Button asChild variant="outline" size="sm" className={actionClasses}>
            <a href={`mailto:${primary.email}?subject=${encodeURIComponent(subject)}`}>
              <MailIcon aria-hidden="true" />
              <span className="truncate">{primary.email}</span>
            </a>
          </Button>
          <a
            href="#contacts"
            className="text-link focus-visible:ring-ring w-fit rounded-sm text-xs font-semibold outline-none hover:underline focus-visible:ring-2"
          >
            {t('aside.allContacts')}
          </a>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Button asChild variant="outline" size="sm" className={actionClasses}>
          <Link href={routes.tenderTool(tender.id, 'tor-letter')}>
            <MailIcon aria-hidden="true" />
            {t('tools.torLetter')}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" className={actionClasses}>
          <Link href={routes.tenderTool(tender.id, 'partners')}>
            <HandshakeIcon aria-hidden="true" />
            {t('tools.partners')}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="text-link w-full justify-start max-sm:h-11"
        >
          <Link href={tendersHref(similar)}>
            <SearchIcon aria-hidden="true" />
            {t('aside.similar')}
          </Link>
        </Button>
        <Show when="signed-in" treatPendingAsSignedOut={false}>
          <ClientMessages locale={locale} namespaces={['webAlerts', 'enums']}>
            <SaveSearchButton
              filters={toFacetParams(similar)}
              suggestedName={t('aside.alertName', { title: tender.title.slice(0, 60) })}
            />
          </ClientMessages>
        </Show>
      </div>
    </PanelFrame>
  );
}
