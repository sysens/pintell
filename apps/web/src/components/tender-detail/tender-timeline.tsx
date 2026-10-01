import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
} from '@pintell/ui';
import { CheckIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/format/dates';
import type { TenderTimelineView, TimelineStep } from '@/lib/tenders/detail-view';

type StatusKey = 'open' | 'closed' | 'awarded' | 'awardPending';

function statusOf(step: TimelineStep): StatusKey | null {
  switch (step.key) {
    case 'published':
    case 'clarification':
      return null;
    case 'deadline':
      return step.done ? 'closed' : 'open';
    case 'award':
      return step.done ? 'awarded' : 'awardPending';
  }
}

function Steps({
  view,
  orientation,
}: {
  view: TenderTimelineView;
  orientation: 'horizontal' | 'vertical';
}) {
  const t = useTranslations('webTenders.timeline');
  const locale = useLocale();
  return (
    <Timeline value={view.completed} orientation={orientation}>
      {view.steps.map((step, index) => {
        const status = statusOf(step);
        return (
          <TimelineItem key={step.key} step={index + 1} className="min-w-0">
            <TimelineHeader>
              <TimelineSeparator />
              <TimelineDate
                dateTime={step.date ?? undefined}
                className="text-foreground font-semibold"
              >
                {step.date === null ? t('notPublished') : formatCalendarDate(step.date, locale)}
              </TimelineDate>
              {/* TimelineTitle is an h3; a step name is not a heading of its own. */}
              <p className="text-heading text-sm font-medium">{t(step.key)}</p>
              <TimelineIndicator className="bg-background group-data-completed/timeline-item:bg-primary group-data-completed/timeline-item:text-primary-foreground flex size-5 items-center justify-center">
                {step.done ? <CheckIcon aria-hidden="true" className="size-3" /> : null}
              </TimelineIndicator>
            </TimelineHeader>
            {status === null ? null : (
              <TimelineContent className="text-xs">{t(status)}</TimelineContent>
            )}
          </TimelineItem>
        );
      })}
    </Timeline>
  );
}

/**
 * Published → questions deadline → submission deadline → award as a ReUI
 * Timeline: across the block from small tablets up, down it on phones, where
 * four steps side by side would not fit. A done step carries a check, not
 * only a colour, and the deadline and award steps say in words where they
 * stand.
 */
export function TenderTimeline({ view }: { view: TenderTimelineView }) {
  const t = useTranslations('webTenders.timeline');
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-heading text-sm font-semibold">{t('title')}</h3>
      <div className="pt-2 sm:hidden">
        <Steps view={view} orientation="vertical" />
      </div>
      <div className="hidden sm:block">
        <Steps view={view} orientation="horizontal" />
      </div>
    </div>
  );
}
