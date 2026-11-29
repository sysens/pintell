import {
  BellRingIcon,
  CalendarClockIcon,
  FileSearchIcon,
  ListFilterIcon,
  MessagesSquareIcon,
  TrophyIcon,
  type LucideIcon,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';

import { dim, SectionHeading } from './section-heading';

const CAPABILITIES = [
  { key: 'search', icon: ListFilterIcon },
  { key: 'deadlines', icon: CalendarClockIcon },
  { key: 'compliance', icon: FileSearchIcon },
  { key: 'alerts', icon: BellRingIcon },
  { key: 'competitors', icon: TrophyIcon },
  { key: 'chat', icon: MessagesSquareIcon },
] as const satisfies readonly { key: string; icon: LucideIcon }[];

/**
 * Six things the product does, each named plainly with what it actually
 * shows, on the page's dark band (the `dark` class scopes the dark tokens): a
 * ruled grid of line icons and wide uppercase titles, with the section's
 * name set very large and faint behind it.
 */
export async function Capabilities() {
  const t = await getTranslations('webHome.capabilities');
  return (
    <section
      aria-labelledby="capabilities-heading"
      className="dark text-foreground relative isolate overflow-hidden bg-[#111]"
    >
      <p
        aria-hidden="true"
        className="text-display pointer-events-none absolute inset-x-0 top-10 -z-10 text-center text-[15vw] leading-none whitespace-nowrap text-white/[0.05] select-none"
      >
        {t('ghost')}
      </p>
      <Container className="flex flex-col gap-14 py-20 lg:py-28">
        <SectionHeading
          id="capabilities-heading"
          title={t.rich('title', { dim })}
          lead={t('lead')}
        />
        <ul className="grid border-t border-white/15 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map(({ key, icon: Icon }) => (
            <li
              key={key}
              className="flex flex-col gap-6 border-b border-l border-white/15 p-7 lg:p-8"
            >
              <Icon aria-hidden="true" strokeWidth={1.5} className="text-heading size-7" />
              <div className="flex flex-col gap-3">
                <h3 className="text-display text-heading text-lg">{t(`${key}Title`)}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{t(`${key}Body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
