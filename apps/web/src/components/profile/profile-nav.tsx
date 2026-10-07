'use client';

import { type AccountType, MAX_PARTNERS } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { CircleCheckIcon, CircleDashedIcon, FileTextIcon, HandshakeIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';

import { isProfileEntity } from '@/lib/profile/entities';
import type { ProfileFormValues } from '@/lib/profile/form';
import { usePartnerList } from '@/lib/profile/queries';
import {
  editorSections,
  type EditorSection,
  PARTNERS_LETTER,
  PROFILE_SECTION_IDS,
} from '@/lib/profile/sections';

import { useEvidenceDocuments } from './evidence-context';
import { useSectionTitle } from './profile-sections';
import { basicsDeclared, collectionAnswered, sectionDeclared } from './profile-progress';

interface NavEntry {
  id: string;
  label: string;
  /** "3 of 5" or the collection's state, in words. */
  status: string;
  complete: boolean;
}

/**
 * The profile's sections with what each already declares, updated as the
 * form is filled in: a company's M3 sections, an expert's card of values and
 * collections, then a company's JV partners (kept beside the profile, so not
 * counted as a section) and the evidence documents. Completion is shown with an icon
 * and in words, never by colour alone; an unanswered section is a gap in the
 * checks, not an error.
 */
export function ProfileNav({ accountType }: { accountType: AccountType }) {
  const t = useTranslations('webProfile');
  const sectionTitle = useSectionTitle();
  const documents = useEvidenceDocuments();
  const { control } = useFormContext<ProfileFormValues>();
  const [name, kind, country, sectors, countries, scalars, collections] = useWatch({
    control,
    name: ['name', 'kind', 'country', 'sectors', 'countries', 'scalars', 'collections'],
  });
  const basics = basicsDeclared({ name, kind, country, sectors, countries });
  const expert = accountType === 'expert';
  const partners = usePartnerList(!expert).data?.items.length;

  const entryOf = (section: EditorSection): NavEntry => {
    const [only] = section.collections;
    if (section.section === null && section.scalars.length === 0 && only !== undefined) {
      // An expert's collection: its own state, in words.
      const collection = collections[only.entity];
      const answered = collectionAnswered(collection);
      return {
        id: section.id,
        label: isProfileEntity(only.entity) ? t(`collections.${only.entity}.title`) : only.entity,
        status: answered
          ? collection?.state === 'none'
            ? t('collections.state.none')
            : t('nav.records', { count: collection?.rows.length ?? 0 })
          : t('collections.state.undeclared'),
        complete: answered,
      };
    }
    const count = sectionDeclared(section, scalars, collections);
    return {
      id: section.id,
      label: section.section === null ? t('expert.scalars.title') : sectionTitle(section.section),
      status: t('nav.declared', { declared: count.declared, total: count.total }),
      complete: count.declared === count.total,
    };
  };

  const entries: NavEntry[] = [
    {
      id: PROFILE_SECTION_IDS.basics,
      label: expert ? t('expert.basics.title') : t('basics.title'),
      status: t('nav.declared', { declared: basics.declared, total: basics.total }),
      complete: basics.declared === basics.total,
    },
    ...editorSections(accountType).map(entryOf),
  ];
  const stored = documents.filter((document) => document.status === 'stored').length;
  const done = entries.filter((entry) => entry.complete).length;
  const evidence: NavEntry = {
    id: PROFILE_SECTION_IDS.evidence,
    label: t('evidence.title'),
    status: t('nav.documents', { count: stored }),
    complete: stored > 0,
  };
  const extras: NavEntry[] = expert
    ? [evidence]
    : [
        {
          id: PROFILE_SECTION_IDS.partners,
          label: `${PARTNERS_LETTER}. ${t('partners.title')}`,
          status:
            partners === undefined
              ? ''
              : t('partners.count', { count: partners, max: MAX_PARTNERS }),
          complete: (partners ?? 0) > 0,
        },
        evidence,
      ];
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
        {[...entries, ...extras].map((entry) => {
          const Icon =
            entry.id === PROFILE_SECTION_IDS.evidence
              ? FileTextIcon
              : entry.id === PROFILE_SECTION_IDS.partners
                ? HandshakeIcon
                : entry.complete
                  ? CircleCheckIcon
                  : CircleDashedIcon;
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
