import type { Locale } from '@pintell/i18n';
import { RadarIcon, TargetIcon, UsersIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';

import { ContactForm, type ContactFormLabels } from './contact-form';

const POINTS = [
  { key: 'opportunities', icon: RadarIcon },
  { key: 'bids', icon: TargetIcon },
  { key: 'people', icon: UsersIcon },
] as const;

const FORM_LABELS = [
  'label',
  'name',
  'email',
  'message',
  'messageHint',
  'trap',
  'submit',
  'sending',
  'nameRequired',
  'emailInvalid',
  'failed',
  'throttled',
  'sentTitle',
  'sentBody',
] as const satisfies readonly (keyof ContactFormLabels)[];

/**
 * What the home address shows a visitor without a session while the site is
 * closed (`SITE_CLOSED`): what Pintell is, the three things it solves, where
 * the product stands, and a form to leave an address. No navigation, no
 * sign-in: members reach sign-in by its address.
 */
export async function ClosedWelcome({ locale }: { locale: Locale }) {
  const t = await getTranslations('webHome.gate');
  const labels = Object.fromEntries(FORM_LABELS.map((key) => [key, t(`form.${key}`)])) as Record<
    keyof ContactFormLabels,
    string
  >;
  return (
    <section aria-labelledby="welcome-title" className="relative isolate flex flex-1 flex-col">
      <div aria-hidden="true" className="bg-dot-grid absolute inset-0 -z-10" />
      <Container className="grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-16 lg:py-20">
        <div className="flex min-w-0 flex-col gap-7">
          <div className="flex flex-col gap-4">
            <h1
              id="welcome-title"
              className="text-[2.25rem] leading-[1.06] tracking-[-0.035em] sm:text-[3rem]"
            >
              {t('title')}
            </h1>
            <p className="text-muted-foreground max-w-2xl text-base leading-relaxed sm:text-lg">
              {t('intro')}
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="text-heading text-base font-semibold">{t('solveTitle')}</h2>
            <ul className="flex flex-col gap-4">
              {POINTS.map(({ key, icon: Icon }) => (
                <li key={key} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-card flex size-9 shrink-0 items-center justify-center rounded-lg border shadow-xs"
                  >
                    <Icon className="size-4" />
                  </span>
                  <p className="max-w-xl pt-1.5 text-[0.9375rem] leading-relaxed">
                    <strong className="text-heading font-semibold">{t(`${key}Title`)}</strong>
                    {' — '}
                    {t(`${key}Body`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-muted-foreground max-w-2xl text-[0.9375rem] leading-relaxed">
            {t('status')}
          </p>
        </div>
        <div className="bg-card shadow-card flex h-fit flex-col gap-5 rounded-xl border p-5 sm:p-6">
          <p className="text-heading text-base leading-snug font-semibold">{t('interested')}</p>
          <ContactForm locale={locale} labels={labels} />
        </div>
      </Container>
    </section>
  );
}
