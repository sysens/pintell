'use client';

import {
  type AccountType,
  profileCollectionsFor,
  profileScalarFieldsFor,
} from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { CircleCheckIcon, CircleDashedIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';

import { profileAnchor } from '@/lib/profile/anchors';
import { isProfileEntity } from '@/lib/profile/entities';
import type { ProfileFormValues } from '@/lib/profile/form';

import { basicsDeclared, collectionAnswered, scalarsDeclared } from './profile-progress';

/** Anchor ids of the two sections that are not collections. */
export const PROFILE_SECTION_IDS = { basics: 'profile-basics', scalars: 'profile-scalars' };

interface NavEntry {
  id: string;
  label: string;
  /** "3 of 5" or the collection's state, in words. */
  status: string;
  complete: boolean;
}

/**
 * The profile's sections with what each already declares, updated as the
 * form is filled in. Completion is shown with an icon and in words, never by
 * colour alone; an unanswered section is a gap in the checks, not an error.
 */
export function ProfileNav({ accountType }: { accountType: AccountType }) {
  const t = useTranslations('webProfile');
  const { control } = useFormContext<ProfileFormValues>();
  const [name, kind, country, sectors, countries, scalars, collections] = useWatch({
    control,
    name: ['name', 'kind', 'country', 'sectors', 'countries', 'scalars', 'collections'],
  });
  const basics = basicsDeclared({ name, kind, country, sectors, countries });
  const fields = scalarsDeclared(profileScalarFieldsFor(accountType), scalars);
  const expert = accountType === 'expert';
  const entries: NavEntry[] = [
    {
      id: PROFILE_SECTION_IDS.basics,
      label: expert ? t('expert.basics.title') : t('basics.title'),
      status: t('nav.declared', { declared: basics.declared, total: basics.total }),
      complete: basics.declared === basics.total,
    },
    {
      id: PROFILE_SECTION_IDS.scalars,
      label: expert ? t('expert.scalars.title') : t('scalars.title'),
      status: t('nav.declared', { declared: fields.declared, total: fields.total }),
      complete: fields.declared === fields.total,
    },
    ...profileCollectionsFor(accountType).map((spec) => {
      const collection = collections[spec.entity];
      const answered = collectionAnswered(collection);
      return {
        id: profileAnchor.collection(spec.entity),
        label: isProfileEntity(spec.entity) ? t(`collections.${spec.entity}.title`) : spec.entity,
        status: answered
          ? collection?.state === 'none'
            ? t('collections.state.none')
            : t('nav.records', { count: collection?.rows.length ?? 0 })
          : t('collections.state.undeclared'),
        complete: answered,
      };
    }),
  ];
  const done = entries.filter((entry) => entry.complete).length;
  return (
    <nav aria-label={t('nav.label')} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5 px-2">
        <p className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
          {t('nav.label')}
        </p>
        <p className="text-heading text-sm font-semibold tabular-nums">
          {t('nav.sections', { done, total: entries.length })}
        </p>
        <span aria-hidden="true" className="bg-muted h-1 overflow-hidden rounded-full">
          <span
            className="bg-primary block h-full rounded-full transition-[width] duration-150"
            style={{ width: `${String((done / entries.length) * 100)}%` }}
          />
        </span>
      </div>
      <ul className="flex flex-col gap-0.5">
        {entries.map((entry) => {
          const Icon = entry.complete ? CircleCheckIcon : CircleDashedIcon;
          return (
            <li key={entry.id}>
              <a
                href={`#${entry.id}`}
                className="hover:bg-muted focus-visible:ring-ring flex items-start gap-2.5 rounded-md px-2 py-2 outline-none focus-visible:ring-2"
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 size-4 shrink-0',
                    entry.complete ? 'text-foreground' : 'text-muted-foreground',
                  )}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="text-foreground text-sm font-medium">{entry.label}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">{entry.status}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
