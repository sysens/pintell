import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';

import { dim, SectionHeading } from './section-heading';

const STEPS = ['find', 'monitor', 'check', 'decide'] as const;

/**
 * Find, monitor, check, decide: four ruled cells with corner ticks, each led by
 * its large step number. It is a sequence, so it is an ordered list; the
 * number is decorative and the list position carries the order for assistive
 * technology. No step is marked as reached: this describes the route, not
 * anyone's progress.
 */
export async function HowItWorks() {
  const t = await getTranslations('webHome.steps');
  return (
    <section aria-labelledby="steps-heading" className="bg-background">
      <Container className="flex flex-col gap-12 py-20 lg:gap-14 lg:py-28">
        <SectionHeading id="steps-heading" title={t.rich('title', { dim })} lead={t('lead')} />
        <ol className="grid sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((key, index) => (
            <li
              key={key}
              className="corner-ticks -mr-px -mb-px flex flex-col gap-4 p-6 lg:min-h-72 lg:p-7"
            >
              <span
                aria-hidden="true"
                className="text-display text-heading text-[3rem] leading-none"
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="text-display text-heading mt-10 text-lg">
                <span className="sr-only">{`${t('step', { number: index + 1 })}: `}</span>
                {t(`${key}Title`)}
              </h3>
              <p className="text-muted-foreground text-[0.9375rem] leading-relaxed">
                {t(`${key}Body`)}
              </p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
