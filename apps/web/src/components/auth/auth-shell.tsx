import { BrandMark } from '@pintell/ui';
import { CalendarClockIcon, ListChecksIcon, QuoteIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { createServerApi } from '@/lib/api/server';
import { settle } from '@/lib/observability';

const PROMISES = [
  { key: 'Feed', icon: ListChecksIcon },
  { key: 'Quote', icon: QuoteIcon },
  { key: 'Deadline', icon: CalendarClockIcon },
] as const;

/**
 * Frame of the sign-in, registration, onboarding and review screens: a near-black
 * brand panel with the page title, the three promises and one live figure,
 * beside the form on a plain surface. Below `lg` the panel shrinks to the
 * title band above the form, in the same reading order.
 */
export async function AuthShell({
  title,
  lead,
  progress,
  children,
}: {
  title: string;
  lead: string;
  /** Registration progress shown above the form (onboarding, review). */
  progress?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations('webAuth.shell');
  const layout = await getTranslations('webLayout.meta');
  const api = await createServerApi({ tags: ['home'] });
  const stats = await settle('auth.stats', api.tenders.stats());
  return (
    <div className="flex flex-1 flex-col lg:grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-labelledby="auth-title" className="surface-inverse flex flex-col lg:border-r">
        <div className="flex w-full max-w-xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 lg:ml-auto lg:px-12 lg:py-16">
          <div className="flex flex-col gap-4">
            <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.06em] uppercase opacity-70">
              <BrandMark size={22} />
              {layout('tagline')}
            </p>
            <h1
              id="auth-title"
              className="text-[1.875rem] leading-[1.1] tracking-[-0.03em] lg:text-[2.5rem]"
            >
              {title}
            </h1>
            <p className="max-w-md text-[0.9375rem] leading-relaxed opacity-75">{lead}</p>
          </div>
          <div className="hidden flex-1 flex-col gap-6 lg:flex">
            <h2 className="sr-only">{t('promisesLabel')}</h2>
            <ul className="flex flex-col gap-5">
              {PROMISES.map(({ key, icon: Icon }) => (
                <li key={key} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-current/15 bg-current/5"
                  >
                    <Icon className="size-5" />
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm font-semibold">{t(`promise${key}Title`)}</p>
                    <p className="text-sm leading-relaxed opacity-70">{t(`promise${key}Body`)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {stats === null ? null : (
              <p className="mt-auto flex items-center gap-2.5 rounded-lg border border-current/15 bg-current/5 px-4 py-3 text-sm font-medium tabular-nums">
                <span aria-hidden="true" className="bg-success size-2 shrink-0 rounded-full" />
                {t('liveFigure', { count: stats.openNotices })}
              </p>
            )}
          </div>
        </div>
      </section>
      <div className="bg-background flex flex-1 flex-col items-center gap-8 px-4 py-10 sm:px-6 lg:py-16">
        {progress === undefined ? null : <div className="w-full max-w-xl">{progress}</div>}
        <div className="flex w-full max-w-xl flex-1 justify-center">{children}</div>
      </div>
    </div>
  );
}
