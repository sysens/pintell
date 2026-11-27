'use client';

import type {
  ExpertLookup,
  ExpertLookupRequestResponse,
  ExpertLookupResponse,
} from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { LoaderCircleIcon, SearchIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { formatCalendarDate } from '@/lib/format/dates';

import { DateSource, Email, partialDate } from './expert-lookup-parts';
import { SearchRefresh } from './search/search-refresh';

function Found({ lookup }: { lookup: ExpertLookup }) {
  const t = useTranslations('webExperts.lookup');
  const locale = useLocale();
  const { project } = lookup;
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2" aria-label={t('positions')}>
        <h3 className="text-muted-foreground text-xs">{t('positions')}</h3>
        {lookup.positions.length === 0 ? (
          <p className="text-muted-foreground">{t('noPositions')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {lookup.positions.map((position) => (
              <li
                key={`${position.title ?? ''}|${position.employer ?? ''}|${position.startDate ?? ''}`}
              >
                <p className="font-medium">
                  {[position.title, position.employer].filter((part) => part !== null).join(' · ')}
                </p>
                <p className="text-muted-foreground text-xs">
                  {[
                    position.startDate === null
                      ? null
                      : t('since', { date: partialDate(position.startDate, locale) }),
                    position.location,
                  ]
                    .filter((part) => part !== null)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      {project === null ? null : (
        <section className="flex flex-col gap-1" aria-label={t('project')}>
          <h3 className="text-muted-foreground text-xs">{t('project')}</h3>
          <p className="font-medium">
            {[project.name, project.country].filter((part) => part !== null).join(' · ')}
          </p>
          {project.funder === null ? null : (
            <p className="text-xs">{t('funder', { funder: project.funder })}</p>
          )}
          {project.summary === null ? null : (
            <p className="text-muted-foreground text-xs leading-relaxed">{project.summary}</p>
          )}
          {project.endDate === null || project.endDateSource === null ? (
            <p className="text-muted-foreground text-xs">{t('endDateUnknown')}</p>
          ) : (
            <div className="bg-muted/40 mt-1 flex flex-col gap-1 rounded-md border p-2">
              <p className="font-medium">
                {t('endDate', { date: partialDate(project.endDate, locale) })}
              </p>
              <DateSource source={project.endDateSource} />
            </div>
          )}
          {project.otherEndDate === null ? null : (
            <div className="mt-1 flex flex-col gap-1 rounded-md border border-dashed p-2">
              <p className="text-warning-foreground text-xs">{t('disputed')}</p>
              <p className="font-medium">
                {t('otherEndDate', { date: partialDate(project.otherEndDate.endDate, locale) })}
              </p>
              <DateSource source={project.otherEndDate.source} />
            </div>
          )}
        </section>
      )}
      <dl className="flex flex-col gap-3">
        <Email label={t('workEmail')} email={lookup.workEmail} />
        <Email label={t('personalEmail')} email={lookup.personalEmail} />
      </dl>
      <p className="text-muted-foreground text-xs">
        {t('checkedAt', { date: formatCalendarDate(lookup.checkedAt.slice(0, 10), locale) })}.{' '}
        {t('disclaimer')}
      </p>
    </div>
  );
}

/**
 * What is known of an expert's present work and contacts, and the button that
 * asks for it to be looked up: the position held now, the project of that
 * work with its end date where a source states one, a work and a personal
 * email. The lookup is made by the worker at external data providers and paid
 * by the deployment, so the text beside the button says what it does and how
 * many the organization has left today. While one is under way the page is
 * read again every few seconds, and what it found appears as it lands.
 *
 * Nothing found here is confirmed by the expert. Each fact carries what is
 * known of it short of that: an address, whether it takes mail, whether two
 * providers agree and whether it is the employer's; a date, whose page states
 * it and whether another page says otherwise.
 *
 * Nothing is rendered on a deployment without a provider and nothing to show.
 */
export function ExpertLookupPanel({
  expertId,
  lookup: known,
}: {
  expertId: string;
  lookup: ExpertLookupResponse;
}) {
  const t = useTranslations('webExperts.lookup');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const router = useRouter();
  const request = useMutation({
    mutationFn: () => api.experts.requestLookup(expertId),
    onSuccess: () => {
      // The page reads the lookup again: it now says one is under way.
      router.refresh();
    },
  });
  const running = known.state === 'running';

  const answer = (response: ExpertLookupRequestResponse): string | null => {
    switch (response.status) {
      case 'queued':
        return null;
      case 'up_to_date':
        return t('upToDate');
      case 'limit_reached':
        return t('limitReached');
      case 'no_profile':
        return t('noProfile');
    }
  };
  const said = request.data === undefined ? null : answer(request.data);

  if (!known.available && known.lookup === null) {
    return null;
  }
  return (
    <DetailSection title={t('title')}>
      <div className="flex flex-col gap-4 text-sm" aria-live="polite">
        {running ? <SearchRefresh /> : null}
        {known.lookup === null ? null : <Found lookup={known.lookup} />}
        {known.canRequest || running ? (
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground text-xs leading-relaxed">
              {t('how', { remaining: known.remainingToday })}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-11"
              disabled={request.isPending || running}
              onClick={() => {
                request.mutate();
              }}
            >
              {request.isPending || running ? (
                <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
              ) : (
                <SearchIcon aria-hidden="true" />
              )}
              {running ? t('running') : t(known.lookup === null ? 'start' : 'refresh')}
            </Button>
          </div>
        ) : null}
        {said === null || running ? null : <p>{said}</p>}
        {known.state === 'failed' && request.data === undefined ? (
          <p className="text-warning-foreground">
            {t(known.failureCode === 'feature_disabled' ? 'failed.disabled' : 'failed.unavailable')}
          </p>
        ) : null}
        {request.error === null ? null : (
          <p role="alert" className="text-destructive-foreground">
            {describe(request.error)}
          </p>
        )}
      </div>
    </DetailSection>
  );
}
