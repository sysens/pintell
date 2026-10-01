import { Inject, Injectable } from '@nestjs/common';
import type {
  GetOrCreateTermBody,
  GetOrCreateTermResponse,
  Term,
  TermListQuery,
  TermListResponse,
} from '@pintell/contracts';

import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { invalidField } from '../shared/errors.js';
import { isUuid } from '../shared/ids.js';
import type { AuditWriter } from './experts.service.js';
import { roleAliases, termKey } from './identity.js';
import { type RoleNames, type TermRow, TermsRepository } from './terms.repository.js';

export type TermStore = Pick<
  TermsRepository,
  'transaction' | 'search' | 'byIds' | 'findByKey' | 'insert' | 'roles'
>;

function toTerm(row: TermRow): Term {
  return { id: row.id, kind: row.kind, name: row.name, usage: row.usage };
}

/**
 * The taxonomy role a job title files under: the role one of whose names
 * (each side of "Team Leader / Project Director", in any language) folds to
 * the same key as the job (legacy `role_aliases`). Null when none does.
 */
export function roleForJob(jobKey: string, roles: readonly RoleNames[]): string | null {
  for (const role of roles) {
    const aliases = [role.nameEn, role.nameUz, role.nameRu].flatMap(roleAliases);
    if (aliases.includes(jobKey)) {
      return role.slug;
    }
  }
  return null;
}

/** Vocabulary type-ahead and get-or-create (L-54). */
@Injectable()
export class TermsService {
  constructor(
    @Inject(TermsRepository) private readonly terms: TermStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
  ) {}

  /** Type-ahead, or with `id` the named values (legacy facet `id=`): a chosen value keeps its name. */
  async list(query: TermListQuery): Promise<TermListResponse> {
    if (query.id !== undefined) {
      const rows = await this.terms.byIds(query.kind, query.id.filter(isUuid));
      return { items: rows.map(toTerm) };
    }
    const key = query.q === undefined ? null : termKey(query.q);
    const rows = await this.terms.search(query.kind, key === '' ? null : key, query.limit);
    return { items: rows.map(toTerm) };
  }

  /**
   * Returns the existing value when the folded name matches (`created: false`);
   * the unique (kind, normalized name) index settles two operators typing the
   * same new value at once. A new job is filed under its taxonomy role.
   */
  async getOrCreate(
    body: GetOrCreateTermBody,
    actor: ConsoleActor,
  ): Promise<GetOrCreateTermResponse> {
    const name = body.name.split(/\s+/u).filter(Boolean).join(' ');
    const key = termKey(name);
    if (key === '') {
      throw invalidField('name', 'too_small', 'Enter a name.');
    }
    const roleSlug = body.kind === 'job' ? roleForJob(key, await this.terms.roles()) : null;
    return this.terms.transaction(async (tx) => {
      const id = await this.terms.insert(
        { kind: body.kind, name, normalizedName: key, roleSlug },
        tx,
      );
      if (id !== null) {
        await this.audit.record(
          auditEntry(actor, {
            action: 'term.create',
            targetType: 'term',
            targetId: id,
            metadata: { kind: body.kind, name, roleSlug },
          }),
          tx,
        );
      }
      const term = await this.terms.findByKey(body.kind, key, tx);
      if (term === null) {
        throw new Error('term vanished between insert and read');
      }
      return { term: toTerm(term), created: id !== null };
    });
  }
}
