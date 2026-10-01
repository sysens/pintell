'use client';

import {
  ACADEMIC_DEGREE_LEVELS,
  type AcademicDegreeLevel,
  type AccountType,
  isCanonicalKey,
  PROFILE_LANGUAGE_PROFICIENCIES,
  type ProfileFieldSpec,
  type ProfileLanguageProficiency,
} from '@pintell/contracts';
import { useMessages, useTranslations } from 'next-intl';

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
 * Labels the profile editor needs per account type: a single value's name (an
 * expert's are worded for a person), and the choices of a closed-list field
 * (the degree scale, a language level) in the viewer's language.
 */
export function useProfileLabels(accountType: AccountType) {
  const t = useTranslations('webProfile.expert');
  const keys = useTranslations('enums.requirementKey');
  const messages = useMessages();
  const personal: Readonly<Record<string, string>> = messages.webProfile.expert.scalarField;

  const scalar = (key: string): string => {
    const worded = accountType === 'expert' ? personal[key] : undefined;
    return worded ?? (isCanonicalKey(key) ? keys(key) : (personal[key] ?? key));
  };

  const optionLabel = (key: string, option: string): string => {
    const degree = key === 'academic_degree_level' ? DEGREE_NAMES.get(option) : undefined;
    if (degree !== undefined) {
      return t(`degreeLevel.${degree}`);
    }
    return key === 'proficiency' && isProficiency(option) ? t(`proficiency.${option}`) : option;
  };

  /** The field's choices, or undefined when it takes free input. */
  const options = (spec: ProfileFieldSpec): FieldOption[] | undefined =>
    spec.options?.map((option) => {
      const value = String(option);
      return { value, label: optionLabel(spec.key, value) };
    });

  return { scalar, options };
}
