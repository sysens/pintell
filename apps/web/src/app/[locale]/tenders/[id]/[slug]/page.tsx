import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TenderChatLauncher } from '@/components/chat/tender-chat-launcher';
import { Container } from '@/components/layout/container';
import { DeadlineCard } from '@/components/tender-detail/deadline-card';
import { DetailActions } from '@/components/tender-detail/detail-actions';
import { DetailHeader } from '@/components/tender-detail/detail-header';
import { OpportunityBody } from '@/components/tender-detail/opportunity-body';
import { withLocale } from '@/i18n/locale-path';
import { permanentRedirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { formatCalendarDate, formatInstant } from '@/lib/format/dates';
import { countryList, upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';
import { funderLabel } from '@/lib/tenders/funder-name';
import { loadTender } from '@/lib/tenders/load-tender';
import { loadMemberPanels } from '@/lib/tenders/member-panels';
import { opportunityView } from '@/lib/tenders/opportunity-view';
import { canonicalTenderSlug } from '@/lib/tenders/tender-slug';

type Props = PageProps<'/[locale]/tenders/[id]/[slug]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const { tender } = await loadTender(id);
  const t = await getTranslations({ locale, namespace: 'webTenders.detail' });
  const enums = await getTranslations({ locale, namespace: 'enums' });
  const description =
    tender.excerpt ??
    t('metaDescription', {
      noticeType: upstreamLabel(locale, 'noticeType', tender.noticeType),
      bank: funderLabel(tender, (source) => enums(`source.${source}`)),
      country: countryList(locale, tender.countries),
      deadline:
        tender.deadline === null
          ? t('metaNoDeadline')
          : formatCalendarDate(tender.deadline.date, locale),
    });
  return pageMetadata({
    locale,
    path: routes.tender(tender.id, tender.title),
    title: tender.title,
    description,
    type: 'article',
  });
}

/**
 * The opportunity page: one template for every bank. The header with the way
 * to respond and the key facts, then the structured blocks a bid decision
 * needs, the bank's original text last; the aside keeps the deadline and the
 * actions in reach.
 */
export default async function TenderPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { id, slug } = await params;
  const { tender, signedIn } = await loadTender(id);
  if (slug !== canonicalTenderSlug(tender.title)) {
    permanentRedirect({ href: routes.tender(tender.id, tender.title), locale });
  }
  const t = await getTranslations('webTenders');
  const chat = await getTranslations('webChat.launcher');
  const synced = formatInstant(tender.lastSyncedAt, locale, DEFAULT_TIME_ZONE);
  const viewer = tender.access === 'full' ? 'member' : 'visitor';
  const panels = tender.access === 'full' ? await loadMemberPanels(tender) : null;
  const today = new Date().toISOString().slice(0, 10);
  const view = opportunityView(tender, panels, viewer, today);
  return (
    <>
      <DetailHeader tender={tender} viewer={viewer} />
      <div className="bg-canvas flex-1">
        <Container className="grid grid-cols-1 items-start gap-5 py-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:py-8 xl:grid-cols-[11rem_minmax(0,1fr)_20rem]">
          <OpportunityBody
            tender={tender}
            view={view}
            panels={panels}
            viewer={viewer}
            pending={signedIn}
            returnTo={withLocale(routes.tender(tender.id, tender.title), locale)}
            locale={locale}
          />
          <aside
            aria-label={t('aside.actions')}
            className="grid gap-5 max-lg:row-start-1 md:max-lg:grid-cols-2 lg:sticky lg:top-20"
          >
            <DeadlineCard tender={tender} />
            <DetailActions tender={tender} locale={locale} />
            {tender.access === 'full' ? (
              <TenderChatLauncher
                tenderId={tender.id}
                labels={{
                  title: chat('title'),
                  label: chat('label'),
                  placeholder: chat('placeholder'),
                  submit: chat('submit'),
                  hint: chat('hint'),
                }}
              />
            ) : null}
          </aside>
        </Container>
        <Container className="pb-8">
          <p className="text-muted-foreground text-xs">
            {t('detail.mirrored', { time: `${synced.date}, ${synced.time}` })}
          </p>
        </Container>
      </div>
    </>
  );
}
