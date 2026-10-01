'use client';

import type { ConsoleOrganizationDetail } from '@pintell/contracts';
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import type { Formatters } from '@/lib/format/use-format';

interface HistoryEvent {
  id: string;
  at: string;
  title: string;
  detail: string | null;
}

/**
 * The organization's lifecycle on ReUI's Timeline, oldest first: registration, the review
 * decision (with its reviewer and note) and the last member activity. Only events that
 * happened are listed, so every step is drawn as done.
 */
export function OrganizationHistory({
  organization,
  format,
}: {
  organization: ConsoleOrganizationDetail;
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.detail');
  const tStatus = useTranslations('enums.organizationStatus');
  const events: HistoryEvent[] = [
    {
      id: 'registered',
      at: organization.createdAt,
      title: t('historyRegistered'),
      detail: null,
    },
  ];
  if (organization.reviewedAt !== null) {
    events.push({
      id: 'reviewed',
      at: organization.reviewedAt,
      title: t('historyReviewed', { status: tStatus(organization.status) }),
      detail: [organization.reviewedBy?.name, organization.reviewNote]
        .filter((part) => part !== null && part !== undefined && part !== '')
        .join(' · '),
    });
  }
  if (organization.lastActiveAt !== null) {
    events.push({
      id: 'lastActive',
      at: organization.lastActiveAt,
      title: t('historyLastActive'),
      detail: null,
    });
  }
  events.sort((a, b) => a.at.localeCompare(b.at));

  return (
    <SectionCard title={t('history')}>
      <Timeline value={events.length} className="ps-1">
        {events.map((event, index) => (
          <TimelineItem key={event.id} step={index + 1}>
            <TimelineHeader>
              <TimelineSeparator />
              <TimelineDate dateTime={event.at}>{format.dateTime(event.at)}</TimelineDate>
              <TimelineTitle className="text-heading text-sm font-medium">
                {event.title}
              </TimelineTitle>
              <TimelineIndicator />
            </TimelineHeader>
            {event.detail === null || event.detail === '' ? null : (
              <TimelineContent className="text-muted-foreground text-[0.8125rem] break-words">
                {event.detail}
              </TimelineContent>
            )}
          </TimelineItem>
        ))}
      </Timeline>
    </SectionCard>
  );
}
