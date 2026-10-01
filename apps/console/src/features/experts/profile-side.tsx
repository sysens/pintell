'use client';

import type { ConsoleExpert, NamedRef } from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { useFormat } from '@/lib/format/use-format';

function Tags({ items }: { items: readonly NamedRef[] }) {
  const t = useTranslations('consoleExperts.profile');
  return items.length === 0 ? (
    <p className="text-muted-foreground text-sm">{t('none')}</p>
  ) : (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item.id} className="bg-muted rounded-sm border px-2 py-0.5 text-xs font-semibold">
          {item.name}
        </li>
      ))}
    </ul>
  );
}

/** Contact details, the LinkedIn profile (opened outside the console) and nothing else. */
export function ContactSection({ expert }: { expert: ConsoleExpert }) {
  const t = useTranslations('consoleExperts.profile');
  const empty = expert.contactInfo === null && expert.linkedinUrl === null;
  return (
    <SectionCard title={t('contact')}>
      {empty ? (
        <p className="text-muted-foreground text-sm">{t('none')}</p>
      ) : (
        <KeyValueList
          layout="stacked"
          items={[
            {
              id: 'contact',
              label: t('contactInfo'),
              value:
                expert.contactInfo === null ? null : (
                  <span className="whitespace-pre-line">{expert.contactInfo}</span>
                ),
            },
            {
              id: 'linkedin',
              label: t('linkedin'),
              value:
                expert.linkedinUrl === null ? null : (
                  <a
                    href={expert.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground inline-flex items-center gap-1 break-all underline-offset-4 hover:underline"
                  >
                    {expert.linkedinUrl}
                    <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="sr-only">{t('newTab')}</span>
                  </a>
                ),
            },
          ]}
        />
      )}
    </SectionCard>
  );
}

/** Jobs drive the roles shown in the header (D70), so they are read here, not edited. */
export function WorkSection({ expert }: { expert: ConsoleExpert }) {
  const t = useTranslations('consoleExperts.profile');
  return (
    <SectionCard
      title={t('jobs')}
      description={t('rolesNote')}
      contentClassName="flex flex-col gap-4"
    >
      <Tags items={expert.jobs} />
      <div className="flex flex-col gap-2">
        <h3 className="text-heading text-sm font-bold">{t('skills')}</h3>
        <Tags items={expert.skills} />
      </div>
    </SectionCard>
  );
}

/** Who added the profile and when it last changed. */
export function RecordSection({ expert }: { expert: ConsoleExpert }) {
  const t = useTranslations('consoleExperts.profile');
  const tRow = useTranslations('consoleExperts.row');
  const tValue = useTranslations('consoleLayout.value');
  const format = useFormat();
  const addedBy =
    expert.addedBy === null
      ? t('notRecorded')
      : (expert.addedBy.name ?? t('unnamedOperator', { id: expert.addedBy.id }));
  return (
    <SectionCard title={t('record')}>
      <KeyValueList
        items={[
          { id: 'addedBy', label: t('addedBy'), value: addedBy },
          {
            id: 'created',
            label: t('created'),
            value: <time dateTime={expert.createdAt}>{format.dateTime(expert.createdAt)}</time>,
          },
          {
            id: 'updated',
            label: t('lastUpdated'),
            value: <time dateTime={expert.updatedAt}>{format.dateTime(expert.updatedAt)}</time>,
          },
          {
            id: 'experience',
            label: t('experienceYears'),
            value:
              expert.experienceYears === null
                ? tValue('empty')
                : tRow('years', { count: expert.experienceYears }),
          },
        ]}
      />
    </SectionCard>
  );
}
