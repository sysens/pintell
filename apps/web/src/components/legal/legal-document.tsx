import type { Locale } from '@pintell/i18n';
import { CalendarIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { MarketingHeader } from '@/components/common/marketing-header';
import { Container } from '@/components/layout/container';
import { formatCalendarDate } from '@/lib/format/dates';

import { LegalToc } from './legal-toc';

/** Date of the current wording of the terms, privacy notice and data-sources page. */
export const LEGAL_UPDATED_ON = '2026-09-24';

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/**
 * A legal page: title, revision date, a table of contents that follows the
 * reader on wide screens, and numbered sections set in a readable measure.
 */
export function LegalDocument({
  locale,
  title,
  intro,
  sections,
  footer,
}: {
  locale: Locale;
  title: string;
  intro: string;
  sections: readonly LegalSection[];
  footer?: ReactNode;
}) {
  const t = useTranslations('webLegal.shared');
  return (
    <div className="bg-canvas flex-1">
      <MarketingHeader
        title={title}
        description={intro}
        meta={
          <span className="text-muted-foreground inline-flex items-center gap-1.5 text-[0.8125rem]">
            <CalendarIcon aria-hidden="true" className="size-4" />
            {t('updated', { date: formatCalendarDate(LEGAL_UPDATED_ON, locale) })}
          </span>
        }
      />
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12 lg:py-14">
        <aside className="print:hidden">
          <div className="bg-card rounded-xl border p-4 lg:sticky lg:top-24 lg:border-0 lg:bg-transparent lg:p-0">
            <LegalToc
              title={t('contents')}
              sections={sections.map((section) => ({ id: section.id, title: section.title }))}
            />
          </div>
        </aside>
        <article className="bg-card flex flex-col gap-10 rounded-xl border p-6 shadow-xs sm:p-10">
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
              <h2
                id={`${section.id}-title`}
                className="flex items-baseline gap-3 text-xl tracking-[-0.01em]"
              >
                <span className="text-muted-foreground font-sans text-sm font-semibold tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {section.title}
              </h2>
              <div className="text-foreground mt-3 text-[0.9375rem] leading-[1.7] [&_p]:max-w-[68ch] [&_p+p]:mt-3">
                {section.body}
              </div>
            </section>
          ))}
          {footer}
        </article>
      </Container>
    </div>
  );
}
