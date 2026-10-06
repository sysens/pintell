'use client';

import {
  ACADEMIC_DEGREE_LEVELS,
  type AcademicDegreeLevel,
  type AccountType,
  isCanonicalKey,
  PROFILE_LANGUAGE_PROFICIENCIES,
  PROFILE_VOCABULARIES,
  type ProfileFieldSpec,
  type ProfileLanguageProficiency,
  type ProfileVocabularyName,
} from '@pintell/contracts';
import { useMessages, useTranslations } from 'next-intl';

import { isProfileEntity } from '@/lib/profile/entities';

/** One choice of a closed-list field, as the select offers it. */
export interface FieldOption {
  value: string;
  label: string;
}

const DEGREES: readonly AcademicDegreeLevel[] = ['none', 'bachelor', 'master', 'doctorate'];

/** `academic_degree_level` value → its name on the scale. */
const DEGREE_NAMES: ReadonlyMap<string, AcademicDegreeLevel> = new Map(
  DEGREES.map((name) => [String(ACADEMIC_DEGREE_LEVELS[name]), name]),
);

function isProficiency(value: string): value is ProfileLanguageProficiency {
  return PROFILE_LANGUAGE_PROFICIENCIES.some((level) => level === value);
}

/**
 * The codes of the controlled vocabularies in the viewer's language. A code
 * without a label (a value stored before the vocabulary) shows as itself.
 */
export function useVocabularyLabels() {
  const messages = useMessages();

  const code = (vocabulary: ProfileVocabularyName, value: string): string => {
    const labels: Readonly<Record<string, string>> = messages.enums.vocab[vocabulary];
    return labels[value] ?? value;
  };

  /** Every code of a vocabulary with its label, in the vocabulary's own order. */
  const vocabulary = (name: ProfileVocabularyName): FieldOption[] => {
    const codes: readonly string[] = PROFILE_VOCABULARIES[name];
    return codes.map((value) => ({ value, label: code(name, value) }));
  };

  return { code, vocabulary };
}

/**
 * Labels the profile editor needs per account type: a single value's name (an
 * expert's are worded for a person), a record field's name, and the choices
 * of a closed-list field (the degree scale, a language level, one code of a
 * vocabulary), all in the viewer's language.
 */
export function useProfileLabels(accountType: AccountType) {
  const t = useTranslations('webProfile.expert');
  const keys = useTranslations('enums.requirementKey');
  const messages = useMessages();
  const { vocabulary } = useVocabularyLabels();
  const personal: Readonly<Record<string, string>> = messages.webProfile.expert.scalarField;
  const named: Readonly<Record<string, string>> = messages.webProfile.scalarField;

  const scalar = (key: string): string => {
    const worded = accountType === 'expert' ? personal[key] : undefined;
    return worded ?? named[key] ?? (isCanonicalKey(key) ? keys(key) : (personal[key] ?? key));
  };

  const recordField = (entity: string, key: string): string => {
    const labels: Readonly<Record<string, string>> = isProfileEntity(entity)
      ? messages.webProfile.recordField[entity]
      : {};
    return labels[key] ?? key;
  };

  const optionLabel = (key: string, option: string): string => {
    const degree = key === 'academic_degree_level' ? DEGREE_NAMES.get(option) : undefined;
    if (degree !== undefined) {
      return t(`degreeLevel.${degree}`);
    }
    return key === 'proficiency' && isProficiency(option) ? t(`proficiency.${option}`) : option;
  };

  /** The field's single choice (a closed list or one code), or undefined when it takes free input. */
  const options = (spec: ProfileFieldSpec): FieldOption[] | undefined => {
    if (spec.kind === 'code' && spec.vocabulary !== undefined) {
      return vocabulary(spec.vocabulary);
    }
    return spec.options?.map((option) => {
      const value = String(option);
      return { value, label: optionLabel(spec.key, value) };
    });
  };

  return { scalar, recordField, options };
}
