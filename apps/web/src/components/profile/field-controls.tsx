'use client';

import {
  PROFILE_SECTOR_CODES,
  PROFILE_SECTORS,
  type ProfileVocabularyName,
} from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/format/dates';
import { listEntries } from '@/lib/profile/fields';

import { type ChoiceGroup, ChoiceList } from './choice-list';
import { useEvidenceDocuments } from './evidence-context';
import { useVocabularyLabels } from './use-profile-labels';

/** What every list control receives from the field around it. */
export interface ListControlProps {
  id: string;
  labelledBy: string;
  describedBy?: string | undefined;
  /** The flat form value: one entry per line. */
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  invalid: boolean;
}

/**
 * Several codes of one vocabulary, written back one per line. Subsectors are
 * grouped under their sector, so "sewerage" is found under water and
 * sanitation rather than in a list of sixty.
 */
export function CodesControl({
  vocabulary,
  ...props
}: ListControlProps & { vocabulary: ProfileVocabularyName }) {
  const labels = useVocabularyLabels();
  const groups: ChoiceGroup[] =
    vocabulary === 'subsectors'
      ? PROFILE_SECTOR_CODES.map((sector) => {
          const codes: readonly string[] = PROFILE_SECTORS[sector];
          return {
            label: labels.code('sectors', sector),
            choices: codes.map((code) => ({ value: code, label: labels.code('subsectors', code) })),
          };
        })
      : [{ label: null, choices: labels.vocabulary(vocabulary) }];
  return (
    <ChoiceList
      {...props}
      groups={groups}
      selected={listEntries(props.value)}
      onChange={(next) => {
        props.onChange(next.join('\n'));
      }}
      unknownLabel={(code) => code}
    />
  );
}

/**
 * The organization's stored evidence documents behind one fact, written back
 * as their ids one per line. Only a stored document can be chosen: one still
 * awaiting its upload backs nothing.
 */
export function EvidenceControl(props: ListControlProps) {
  const t = useTranslations('webProfile.evidence.picker');
  const types = useTranslations('enums.vocab.evidence_types');
  const locale = useLocale();
  const documents = useEvidenceDocuments();
  const selected = listEntries(props.value);
  const choices = documents
    .filter((document) => document.status === 'stored')
    .map((document) => ({
      value: document.id,
      label: document.label ?? document.filename,
      detail:
        document.issuedOn === null
          ? types(document.evidenceType)
          : `${types(document.evidenceType)} · ${formatCalendarDate(document.issuedOn, locale)}`,
    }));
  if (choices.length === 0 && selected.length === 0) {
    return (
      <p
        id={props.id}
        className="text-muted-foreground rounded-md border border-dashed p-2 text-xs"
      >
        {t('none')}
      </p>
    );
  }
  return (
    <ChoiceList
      {...props}
      groups={[{ label: null, choices }]}
      selected={selected}
      onChange={(next) => {
        props.onChange(next.join('\n'));
      }}
      unknownLabel={() => t('missing')}
    />
  );
}
