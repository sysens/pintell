import type { Executor } from '@pintell/db';
import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  experts,
  expertTermLinks,
  expertTypeLinks,
  terms,
} from '@pintell/db/schema';
import { and, eq } from 'drizzle-orm';

import type { RoleNames } from '../terms.repository.js';
import { roleForJob } from '../terms.service.js';
import { type PlannedExpert, termId, type TermNeed } from './import-rows.js';

/** A vocabulary term as the import needs it: its id, and for a job the taxonomy role it files under. */
export interface KnownTerm {
  readonly id: string;
  readonly roleSlug: string | null;
}

/**
 * Get-or-create of the terms a row names, exactly as an operator's entry does
 * it: one row per kind and folded name, and a job whose name is an alias of a
 * taxonomy role files under that role from its creation.
 */
export async function ensureTerms(
  tx: Executor,
  needs: readonly TermNeed[],
  known: Map<string, KnownTerm>,
  roles: readonly RoleNames[],
): Promise<number> {
  let created = 0;
  for (const term of needs) {
    const id = termId(term.kind, term.key);
    if (known.has(id)) {
      continue;
    }
    const roleSlug = term.kind === 'job' ? roleForJob(term.key, roles) : null;
    const [inserted] = await tx
      .insert(terms)
      .values({ kind: term.kind, name: term.name, normalizedName: term.key, roleSlug })
      .onConflictDoNothing({ target: [terms.kind, terms.normalizedName] })
      .returning({ id: terms.id, roleSlug: terms.roleSlug });
    if (inserted !== undefined) {
      known.set(id, inserted);
      created += 1;
      continue;
    }
    // Another writer created it between the load and this insert.
    const [existing] = await tx
      .select({ id: terms.id, roleSlug: terms.roleSlug })
      .from(terms)
      .where(and(eq(terms.kind, term.kind), eq(terms.normalizedName, term.key)));
    if (existing !== undefined) {
      known.set(id, existing);
    }
  }
  return created;
}

/**
 * Writes one planned expert with its profile rows in the caller's
 * transaction. A profile that lists no dated history gets its current
 * engagement as one undated experience, which is what the directory card
 * shows as the latest job.
 */
export async function writeExpert(
  tx: Executor,
  planned: PlannedExpert,
  known: ReadonlyMap<string, KnownTerm>,
  taxonomy: ReadonlySet<string>,
): Promise<string> {
  const { row } = planned;
  const term = (kind: TermNeed['kind'], name: string | null): KnownTerm | null => {
    const need = planned.terms.find((entry) => entry.kind === kind && entry.name === name);
    return need === undefined ? null : (known.get(termId(need.kind, need.key)) ?? null);
  };
  const [expert] = await tx
    .insert(experts)
    .values({
      fullName: row.fullName,
      identityKey: planned.identityKey,
      categoryId: planned.categoryId,
      briefInfo: row.headline,
      about: row.about,
      linkedinUrl: planned.linkedinUrl,
      source: row.source,
      sourceRef: row.sourceRef,
    })
    .returning({ id: experts.id });
  if (expert === undefined) {
    throw new Error(`Expert ${row.source}:${row.sourceRef} was not inserted.`);
  }
  const expertId = expert.id;

  const history =
    row.experiences.length > 0
      ? row.experiences
      : row.currentTitle === null && row.company === null
        ? []
        : [
            {
              title: row.currentTitle,
              company: row.company,
              country: row.country,
              startDate: null,
              endDate: null,
            },
          ];
  if (history.length > 0) {
    await tx.insert(expertExperiences).values(
      history.map((entry, ordinal) => ({
        expertId,
        jobTermId: term('job', entry.title)?.id ?? null,
        organizationTermId: term('organization', entry.company)?.id ?? null,
        regionTermId: term('region', entry.country)?.id ?? null,
        startDate: entry.startDate,
        endDate: entry.endDate,
        ordinal,
      })),
    );
  }
  if (row.educations.length > 0) {
    await tx.insert(expertEducations).values(
      row.educations.map((entry, ordinal) => ({
        expertId,
        institutionTermId: term('organization', entry.institution)?.id ?? null,
        degree: entry.degree,
        fieldOfStudy: entry.fieldOfStudy,
        startDate: entry.startDate,
        endDate: entry.endDate,
        ordinal,
      })),
    );
  }
  const languages = row.languages.flatMap((entry, ordinal) => {
    const language = term('language', entry.name);
    return language === null
      ? []
      : [{ expertId, languageTermId: language.id, proficiency: entry.proficiency, ordinal }];
  });
  if (languages.length > 0) {
    await tx
      .insert(expertLanguages)
      .values(languages)
      .onConflictDoNothing({
        target: [expertLanguages.expertId, expertLanguages.languageTermId],
      });
  }
  const certificates = row.certificates.flatMap((entry, ordinal) => {
    const certificate = term('certificate', entry.name);
    return certificate === null
      ? []
      : [
          {
            expertId,
            certificateTermId: certificate.id,
            issuerTermId: term('organization', entry.issuer)?.id ?? null,
            ordinal,
          },
        ];
  });
  if (certificates.length > 0) {
    await tx.insert(expertCertifications).values(certificates);
  }

  // The jobs the profile is known by, and the taxonomy roles those jobs file under.
  const jobs = [row.currentTitle, ...row.experiences.map((entry) => entry.title)]
    .map((title) => term('job', title))
    .filter((job) => job !== null);
  const jobIds = [...new Set(jobs.map((job) => job.id))];
  if (jobIds.length > 0) {
    await tx
      .insert(expertTermLinks)
      .values(jobIds.map((jobId) => ({ expertId, termId: jobId })))
      .onConflictDoNothing();
  }
  const roleSlugs = [
    ...new Set([
      ...jobs.flatMap((job) => (job.roleSlug === null ? [] : [job.roleSlug])),
      ...row.roleSlugs.filter((slug) => taxonomy.has(slug)),
    ]),
  ];
  if (roleSlugs.length > 0) {
    await tx
      .insert(expertTypeLinks)
      .values(roleSlugs.map((typeSlug) => ({ expertId, typeSlug })))
      .onConflictDoNothing();
  }
  return expertId;
}
