import {
  degreeSchema,
  languageProficiencySchema,
  slugSchema,
  type TermKind,
} from '@pintell/contracts';
import { z } from 'zod';

import { canonicalLinkedinUrl, expertNameKey, termKey } from '../identity.js';

/*
 * A bulk import of expert profiles (legacy L-80). One row is one person, in a
 * source-neutral shape: whoever exports a spreadsheet or a data provider's
 * list converts it to this JSON once, and the importer never learns a file
 * format. Vocabulary values are names here, not term ids — the importer
 * get-or-creates each term exactly as an operator typing it would.
 */

const text = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => {
      const trimmed = value?.replace(/\s+/gu, ' ').trim() ?? '';
      return trimmed === '' ? null : trimmed.slice(0, max);
    });

/** `YYYY-MM-DD`; a year or a month alone is the converter's to complete. */
const day = z.iso
  .date()
  .nullish()
  .transform((value) => value ?? null);

export const expertImportRowSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  /** The seat (`expert_categories.slug`) the person is added under. */
  categorySlug: slugSchema,
  /**
   * Taxonomy roles (`expert_types.slug`) the source files the person under,
   * besides the ones their job titles derive. A person holds one seat but may
   * work in several roles: the roles are how they are found for the others.
   * A slug the taxonomy does not have is dropped.
   */
  roleSlugs: z.array(slugSchema).max(10).default([]),
  /** Where the profile came from and its id there: what makes a re-run skip it. */
  source: z.string().trim().min(1).max(40),
  sourceRef: z.string().trim().min(1).max(100),
  linkedinUrl: text(2048),
  headline: text(500),
  about: text(10_000),
  /** The current engagement, for a profile that lists no dated history. */
  currentTitle: text(200),
  company: text(200),
  country: text(100),
  experiences: z
    .array(
      z.object({
        title: text(200),
        company: text(200),
        country: text(100),
        startDate: day,
        endDate: day,
      }),
    )
    .max(100)
    .default([]),
  educations: z
    .array(
      z.object({
        institution: text(200),
        degree: degreeSchema.nullish().transform((value) => value ?? null),
        fieldOfStudy: text(200),
        startDate: day,
        endDate: day,
      }),
    )
    .max(30)
    .default([]),
  languages: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        proficiency: languageProficiencySchema.nullish().transform((value) => value ?? null),
      }),
    )
    .max(30)
    .default([]),
  certificates: z
    .array(z.object({ name: z.string().trim().min(1).max(200), issuer: text(200) }))
    .max(100)
    .default([]),
});
export type ExpertImportRow = z.infer<typeof expertImportRowSchema>;

/** Why a row was not imported. */
export type ImportSkip =
  | 'invalid'
  | 'unknown_category'
  | 'no_name_key'
  | 'duplicate_source'
  | 'duplicate_name'
  | 'duplicate_linkedin';

export interface TermNeed {
  readonly kind: TermKind;
  readonly name: string;
  readonly key: string;
}

/** A row ready to write: its identity resolved and every vocabulary value it names. */
export interface PlannedExpert {
  readonly row: ExpertImportRow;
  readonly identityKey: string;
  /** Null when the link is missing or not a person's profile; the person is still imported. */
  readonly linkedinUrl: string | null;
  readonly categoryId: string;
  readonly terms: readonly TermNeed[];
}

/** What the directory already holds, and what earlier rows of this run claimed. */
export interface Taken {
  readonly sources: Set<string>;
  readonly names: Set<string>;
  readonly linkedin: Set<string>;
}

export const sourceKey = (source: string, ref: string): string => `${source}\u0000${ref}`;
export const termId = (kind: TermKind, key: string): string => `${kind}\u0000${key}`;

function need(kind: TermKind, name: string | null): TermNeed[] {
  const key = name === null ? '' : termKey(name);
  return name === null || key === '' ? [] : [{ kind, name, key }];
}

/** Every term a row names, each once. */
export function termsOf(row: ExpertImportRow): TermNeed[] {
  const all = [
    ...need('job', row.currentTitle),
    ...need('organization', row.company),
    ...need('region', row.country),
    ...row.experiences.flatMap((entry) => [
      ...need('job', entry.title),
      ...need('organization', entry.company),
      ...need('region', entry.country),
    ]),
    ...row.educations.flatMap((entry) => need('organization', entry.institution)),
    ...row.languages.flatMap((entry) => need('language', entry.name)),
    ...row.certificates.flatMap((entry) => [
      ...need('certificate', entry.name),
      ...need('organization', entry.issuer),
    ]),
  ];
  return [...new Map(all.map((term) => [termId(term.kind, term.key), term])).values()];
}

/**
 * Decides one row against the directory's own identity rules (the same an
 * operator's entry meets): one profile per source id, per name key and per
 * LinkedIn profile. A planned row claims its keys, so a file that lists a
 * person twice imports them once.
 */
export function planRow(
  input: object,
  categories: ReadonlyMap<string, string>,
  taken: Taken,
):
  | { readonly ok: true; readonly planned: PlannedExpert }
  | { readonly ok: false; readonly skip: ImportSkip } {
  const parsed = expertImportRowSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, skip: 'invalid' };
  }
  const row = parsed.data;
  const categoryId = categories.get(row.categorySlug);
  if (categoryId === undefined) {
    return { ok: false, skip: 'unknown_category' };
  }
  const identityKey = expertNameKey(row.fullName);
  if (identityKey === null) {
    return { ok: false, skip: 'no_name_key' };
  }
  const source = sourceKey(row.source, row.sourceRef);
  if (taken.sources.has(source)) {
    return { ok: false, skip: 'duplicate_source' };
  }
  if (taken.names.has(identityKey)) {
    return { ok: false, skip: 'duplicate_name' };
  }
  const link = row.linkedinUrl === null ? null : canonicalLinkedinUrl(row.linkedinUrl);
  const linkedinUrl = link?.ok === true ? link.url : null;
  if (linkedinUrl !== null && taken.linkedin.has(linkedinUrl)) {
    return { ok: false, skip: 'duplicate_linkedin' };
  }
  taken.sources.add(source);
  taken.names.add(identityKey);
  if (linkedinUrl !== null) {
    taken.linkedin.add(linkedinUrl);
  }
  return { ok: true, planned: { row, identityKey, linkedinUrl, categoryId, terms: termsOf(row) } };
}
