'use client';

import type { Assessment, DecisionCard } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import {
  CircleXIcon,
  FilePlusIcon,
  MessageCircleQuestionMarkIcon,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useMemo } from 'react';

import { inLocale } from '@/lib/compliance/localized';

type ListKey = 'gaps' | 'needsEvidence' | 'needsClarification';

interface ListSpec {
  list: ListKey;
  icon: LucideIcon;
  tone: string;
}

/** What keeps the firm out, then what a document would settle, then what only the client can. */
const LISTS: readonly ListSpec[] = [
  { list: 'gaps', icon: CircleXIcon, tone: 'text-destructive-foreground' },
  { list: 'needsEvidence', icon: FilePlusIcon, tone: 'text-warning-foreground' },
  {
    list: 'needsClarification',
    icon: MessageCircleQuestionMarkIcon,
    tone: 'text-warning-foreground',
  },
];

/**
 * The card's three to-do lists, each item the requirement's own label linking
 * to its card below (the card's heading carries `requirement-<id>`). Empty
 * lists are left out; with all three empty nothing is rendered.
 */
export function DecisionLists({
  decision,
  groups,
}: {
  decision: DecisionCard;
  groups: Assessment['groups'];
}) {
  const locale = useLocale();
  const labels = useMemo(() => {
    const byId = new Map<string, string>();
    for (const group of groups) {
      for (const requirement of group.requirements) {
        byId.set(requirement.id, inLocale(requirement.labels, locale));
      }
    }
    return byId;
  }, [groups, locale]);
  const lists = LISTS.filter(({ list }) => decision[list].length > 0);
  if (lists.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-4">
      {lists.map((spec) => (
        <RequirementList key={spec.list} spec={spec} ids={decision[spec.list]} labels={labels} />
      ))}
    </div>
  );
}

function RequirementList({
  spec,
  ids,
  labels,
}: {
  spec: ListSpec;
  ids: readonly string[];
  labels: ReadonlyMap<string, string>;
}) {
  const t = useTranslations('webCompliance.decision.lists');
  const headingId = useId();
  const shown = ids.flatMap((id) => {
    const label = labels.get(id);
    return label === undefined ? [] : [{ id, label }];
  });
  // Ids come from the same assessment as the cards; a gap here is reported, not hidden.
  const unlisted = ids.length - shown.length;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="text-heading flex items-center gap-1.5 text-sm font-semibold">
        <spec.icon aria-hidden="true" className={cn('size-4 shrink-0', spec.tone)} />
        {t(spec.list)}{' '}
        <span className="text-muted-foreground font-normal tabular-nums">({ids.length})</span>
      </h3>
      <p className="text-muted-foreground text-xs">{t(`${spec.list}Lead`)}</p>
      {shown.length > 0 ? (
        <ul className="marker:text-muted-foreground flex list-disc flex-col gap-1 pl-5 text-sm">
          {shown.map(({ id, label }) => (
            <li key={id}>
              <a
                href={`#requirement-${id}`}
                className="text-link focus-visible:ring-ring rounded-sm outline-none hover:underline focus-visible:ring-2"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {unlisted > 0 ? (
        <p className="text-muted-foreground text-xs">{t('unlisted', { count: unlisted })}</p>
      ) : null}
    </section>
  );
}
