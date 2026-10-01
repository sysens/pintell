import { IconTile } from '@pintell/ui';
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

import { SectionHeading } from './section-heading';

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
 * shows. A ruled grid rather than floating cards: it reads as one inventory.
 */
export async function Capabilities() {
  const t = await getTranslations('webHome.capabilities');
  return (
    <section aria-labelledby="capabilities-heading" className="bg-subtle border-y">
      <Container className="flex flex-col gap-10 py-16 lg:py-24">
        <SectionHeading id="capabilities-heading" title={t('title')} lead={t('lead')} />
        <ul className="bg-border grid gap-px overflow-hidden rounded-xl border sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map(({ key, icon: Icon }) => (
            <li key={key} className="bg-card flex flex-col gap-4 p-6 lg:p-7">
              <IconTile variant="frame" size="lg" aria-hidden="true">
                <Icon />
              </IconTile>
              <div className="flex flex-col gap-2">
                <h3 className="text-heading text-[1.0625rem] font-semibold">{t(`${key}Title`)}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{t(`${key}Body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
