import { cn } from '@pintell/ui';
import { CircleMinusIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';

type Verdict = 'met' | 'notMet' | 'unknown';

/** The example card's requirements: what the verdict is and where it was read. */
const REQUIREMENTS = [
  { key: 'req1', verdict: 'notMet' },
  { key: 'req2', verdict: 'met' },
  { key: 'req3', verdict: 'met' },
  { key: 'req4', verdict: 'unknown' },
] as const satisfies readonly { key: string; verdict: Verdict }[];

const TONE: Record<Verdict, string> = {
  met: 'text-success-foreground',
  notMet: 'text-destructive-foreground',
  unknown: 'text-muted-foreground',
};

const FEATURES = [
  ['source', 'states'],
  ['team', 'time'],
] as const;

/** Two of the four notes beside the card; the left column is right-aligned from lg. */
async function Features({
  keys,
  className,
}: {
  keys: (typeof FEATURES)[number];
  className?: string;
}) {
  const t = await getTranslations('webHome.fit');
  return (
    <ul
      className={cn('grid content-center gap-8 sm:grid-cols-2 lg:grid-cols-1 lg:gap-14', className)}
    >
      {keys.map((key) => (
        <li key={key} className="flex flex-col gap-2">
          <h3 className="text-display text-base text-white">{t(`${key}Title`)}</h3>
          <p className="text-sm leading-relaxed text-white/80">{t(`${key}Body`)}</p>
        </li>
      ))}
    </ul>
  );
}

/**
 * What the tender page answers first, shown on the blue stage: a centred
 * headline, and between four short notes an example card, labelled as one,
 * with the verdict and four requirements in the product's three verdicts
 * (met, not met, not established), each with the page it was read from. The
 * card is an illustration, not a real tender: a real verdict needs the
 * visitor's own company profile.
 */
export async function FitShowcase() {
  const t = await getTranslations('webHome.fit');
  return (
    <section
      aria-labelledby="fit-heading"
      className="bg-electric-stage relative isolate overflow-hidden text-white"
    >
      <Container className="flex flex-col gap-14 py-20 lg:gap-16 lg:py-28">
        <div className="flex flex-col items-center gap-5 text-center">
          <h2
            id="fit-heading"
            className="text-display max-w-3xl text-[2rem] text-white sm:text-[2.75rem] lg:text-[3.5rem]"
          >
            {t('title')}
          </h2>
          <p className="max-w-xl text-base leading-snug text-white/80 sm:text-lg">{t('lead')}</p>
        </div>
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)_minmax(0,1fr)]">
          <Features keys={FEATURES[0]} className="order-2 lg:order-1 lg:text-right" />
          <figure className="bg-card text-card-foreground order-1 rounded-md p-5 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] sm:p-6 lg:order-2">
            <figcaption className="label-mono text-muted-foreground">
              {`${t('example')} / ${t('cardMeta')}`}
            </figcaption>
            <p className="text-heading mt-2 text-lg leading-snug font-semibold">{t('cardTitle')}</p>
            <div className="bg-destructive/10 mt-4 flex gap-3 rounded-sm p-3.5">
              <CircleMinusIcon
                aria-hidden="true"
                className="text-destructive-foreground mt-0.5 size-4.5 shrink-0"
              />
              <div className="flex flex-col gap-0.5">
                <p className="text-destructive-foreground font-semibold">{t('verdict')}</p>
                <p className="text-foreground/80 text-sm">{t('verdictBody')}</p>
              </div>
            </div>
            <ul className="mt-2 divide-y">
              {REQUIREMENTS.map(({ key, verdict }) => (
                <li
                  key={key}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)_auto]"
                >
                  <span className={cn('label-mono col-span-2 sm:col-span-1', TONE[verdict])}>
                    {t(verdict)}
                  </span>
                  <span className="text-foreground">{t(`${key}Text`)}</span>
                  <span className="label-mono text-heading border px-1.5 py-0.5 text-[0.65rem] whitespace-nowrap">
                    {t(`${key}Page`)}
                  </span>
                </li>
              ))}
            </ul>
          </figure>
          <Features keys={FEATURES[1]} className="order-3" />
        </div>
      </Container>
    </section>
  );
}
