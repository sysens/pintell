import {
  cn,
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';

import { SectionHeading } from './section-heading';

const STEPS = ['find', 'monitor', 'check', 'decide'] as const;

/*
 * Overrides of ReUI's geometry carry ReUI's own orientation variants, so they
 * replace its classes instead of losing to them on stylesheet order.
 */
const VERTICAL = {
  item: 'group-data-[orientation=vertical]/timeline:ms-12 group-data-[orientation=vertical]/timeline:not-last:pb-10',
  separator:
    'group-data-[orientation=vertical]/timeline:-left-7.5 group-data-[orientation=vertical]/timeline:h-[calc(100%-2.75rem)] group-data-[orientation=vertical]/timeline:translate-y-10',
  indicator: 'group-data-[orientation=vertical]/timeline:-left-7.5',
};
const HORIZONTAL = {
  item: 'group-data-[orientation=horizontal]/timeline:mt-14 group-data-[orientation=horizontal]/timeline:not-last:pe-10',
  separator:
    'group-data-[orientation=horizontal]/timeline:-top-9.5 group-data-[orientation=horizontal]/timeline:w-[calc(100%-3rem)] group-data-[orientation=horizontal]/timeline:translate-x-11',
  indicator: 'group-data-[orientation=horizontal]/timeline:-top-9.5',
};

interface Step {
  key: (typeof STEPS)[number];
  label: string;
  title: string;
  body: string;
}

/**
 * ReUI's Timeline in one orientation. The indicator is widened to carry the
 * step number, so separators start below (vertical) or beside (horizontal) it.
 */
function StepsTimeline({
  steps,
  orientation,
  className,
}: {
  steps: readonly Step[];
  orientation: 'horizontal' | 'vertical';
  className?: string;
}) {
  const geometry = orientation === 'vertical' ? VERTICAL : HORIZONTAL;
  return (
    <Timeline defaultValue={0} orientation={orientation} className={className}>
      {steps.map((step, index) => (
        <TimelineItem key={step.key} step={index + 1} className={geometry.item}>
          <TimelineHeader>
            <TimelineSeparator className={cn('bg-border-strong', geometry.separator)} />
            <TimelineDate asChild>
              <p className="text-muted-foreground font-semibold tracking-[0.04em] uppercase">
                {step.label}
              </p>
            </TimelineDate>
            <TimelineTitle className="text-heading font-display text-xl font-semibold">
              {step.title}
            </TimelineTitle>
            <TimelineIndicator
              className={cn(
                'bg-card text-foreground border-border-strong flex size-9 items-center justify-center text-sm font-bold tabular-nums',
                geometry.indicator,
              )}
            >
              {index + 1}
            </TimelineIndicator>
          </TimelineHeader>
          <TimelineContent className="mt-2 max-w-xl text-[0.9375rem] leading-relaxed">
            {step.body}
          </TimelineContent>
        </TimelineItem>
      ))}
    </Timeline>
  );
}

/**
 * Find, monitor, check, decide: the four steps on ReUI's Timeline, across the
 * page on wide screens and down it on narrow ones (only one is displayed, so
 * assistive technology meets the steps once). No step is marked as reached:
 * this describes the route, not anyone's progress.
 */
export async function HowItWorks() {
  const t = await getTranslations('webHome.steps');
  const steps: Step[] = STEPS.map((key, index) => ({
    key,
    label: t('step', { number: index + 1 }),
    title: t(`${key}Title`),
    body: t(`${key}Body`),
  }));
  return (
    <section aria-labelledby="steps-heading" className="bg-background">
      <Container className="flex flex-col gap-10 py-16 lg:gap-12 lg:py-24">
        <SectionHeading id="steps-heading" title={t('title')} lead={t('lead')} />
        <StepsTimeline steps={steps} orientation="vertical" className="lg:hidden" />
        <StepsTimeline steps={steps} orientation="horizontal" className="hidden lg:flex" />
      </Container>
    </section>
  );
}
