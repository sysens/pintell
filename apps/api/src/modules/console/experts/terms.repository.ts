import { Injectable } from '@nestjs/common';
import type { TermKind } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  expertCertifications,
  expertEducations,
  expertExperiences,
  expertLanguages,
  expertOrganizations,
  expertTermLinks,
  expertTypes,
  terms,
} from '@pintell/db/schema';
import { and, asc, eq, inArray, isNotNull, like, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { containsPattern } from '../shared/sql.js';

export interface TermRow {
  readonly id: string;
  readonly kind: TermKind;
  readonly name: string;
  readonly usage: number;
}

export interface RoleNames {
  readonly slug: string;
  readonly nameEn: string;
  readonly nameUz: string;
  readonly nameRu: string;
}

/** Distinct experts whose profile references the term, in any of the six places. */
const usage = sql<number>`(select count(distinct refs.expert_id) from (
  select ${expertTermLinks.expertId} as expert_id from ${expertTermLinks} where ${expertTermLinks.termId} = ${terms.id}
  union all select ${expertExperiences.expertId} from ${expertExperiences} where ${terms.id} in (${expertExperiences.organizationTermId}, ${expertExperiences.jobTermId}, ${expertExperiences.regionTermId})
  union all select ${expertEducations.expertId} from ${expertEducations} where ${expertEducations.institutionTermId} = ${terms.id}
  union all select ${expertLanguages.expertId} from ${expertLanguages} where ${expertLanguages.languageTermId} = ${terms.id}
  union all select ${expertOrganizations.expertId} from ${expertOrganizations} where ${expertOrganizations.organizationTermId} = ${terms.id}
  union all select ${expertCertifications.expertId} from ${expertCertifications} where ${terms.id} in (${expertCertifications.certificateTermId}, ${expertCertifications.issuerTermId})
) as refs)`.mapWith(Number);

const termColumns = { id: terms.id, kind: terms.kind, name: terms.name, usage };

/** The six shared vocabularies of the directory (L-54), one table keyed by kind. */
@Injectable()
export class TermsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  /** Type-ahead: exact folded match first, then prefix, then anywhere; most used next. */
  async search(kind: TermKind, key: string | null, limit: number): Promise<TermRow[]> {
    const rank =
      key === null
        ? sql`0`
        : sql`case when ${terms.normalizedName} = ${key} then 0 when ${terms.normalizedName} like ${containsPattern(key).slice(1)} then 1 else 2 end`;
    // `4` is the usage column: ordering by position reuses it instead of recomputing it.
    return this.database.db
      .select(termColumns)
      .from(terms)
      .where(
        and(
          eq(terms.kind, kind),
          key === null ? undefined : like(terms.normalizedName, containsPattern(key)),
        ),
      )
      .orderBy(rank, sql`4 desc`, asc(terms.name))
      .limit(limit);
  }

  /** Exactly these values of the kind, used or not, by name. */
  async byIds(kind: TermKind, ids: readonly string[]): Promise<TermRow[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.database.db
      .select(termColumns)
      .from(terms)
      .where(and(eq(terms.kind, kind), inArray(terms.id, [...ids])))
      .orderBy(asc(terms.name));
  }

  async findByKey(kind: TermKind, key: string, executor: Executor): Promise<TermRow | null> {
    const [row] = await executor
      .select(termColumns)
      .from(terms)
      .where(and(eq(terms.kind, kind), eq(terms.normalizedName, key)))
      .limit(1);
    return row ?? null;
  }

  /** Inserts unless the folded name exists for the kind; returns the new id or null. */
  async insert(
    values: { kind: TermKind; name: string; normalizedName: string; roleSlug: string | null },
    executor: Executor,
  ): Promise<string | null> {
    const [row] = await executor
      .insert(terms)
      .values(values)
      .onConflictDoNothing({ target: [terms.kind, terms.normalizedName] })
      .returning({ id: terms.id });
    return row?.id ?? null;
  }

  /** Taxonomy roles (second level), whose names are the aliases a job files under. */
  async roles(): Promise<RoleNames[]> {
    return this.database.db
      .select({
        slug: expertTypes.slug,
        nameEn: expertTypes.nameEn,
        nameUz: expertTypes.nameUz,
        nameRu: expertTypes.nameRu,
      })
      .from(expertTypes)
      .where(isNotNull(expertTypes.parentSlug))
      .orderBy(asc(expertTypes.position));
  }
}
