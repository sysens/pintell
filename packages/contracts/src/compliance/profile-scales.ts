/**
 * `academic_degree_level`: an expert's highest completed degree as a number,
 * so a requirement can compare it (`>= 2` reads "at least a master's"):
 * 0 no degree, 1 bachelor's, 2 master's, 3 doctorate.
 */
export const ACADEMIC_DEGREE_LEVELS = { none: 0, bachelor: 1, master: 2, doctorate: 3 } as const;
export type AcademicDegreeLevel = keyof typeof ACADEMIC_DEGREE_LEVELS;

/** `languages[].proficiency`, lowest first. */
export const PROFILE_LANGUAGE_PROFICIENCIES = ['basic', 'working', 'fluent', 'native'] as const;
export type ProfileLanguageProficiency = (typeof PROFILE_LANGUAGE_PROFICIENCIES)[number];
