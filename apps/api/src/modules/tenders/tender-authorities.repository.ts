import { Injectable } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { notices } from '@pintell/db/schema';
import { type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { likePattern } from '../awards/awards.repository.js';

/** One contracting authority and how many notices name it. */
export interface AuthorityRow {
  readonly name: string;
  readonly count: number;
}

/**
 * Contracting authorities as notices name their contact organisation, most
 * notices first. The name is trimmed exactly as the `authority` filter trims
 * it, and only names that filter accepts (2 to 300 characters) are listed, so
 * every suggestion can be picked. `q` matches any part, case-insensitively,
 * with LIKE's own wildcards taken literally.
 */
export function authoritiesQuery(q: string | undefined, limit: number): SQL {
  const name = sql`btrim(${notices.contactOrganization})`;
  const matching = q === undefined ? sql`` : sql` and ${name} ilike ${likePattern(q)}`;
  return sql`select ${name} as name, count(*)::int as count from ${notices} where char_length(${name}) between 2 and 300${matching} group by 1 order by 2 desc, 1 limit ${limit}`;
}

@Injectable()
export class TenderAuthoritiesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async search(q: string | undefined, limit: number): Promise<AuthorityRow[]> {
    const rows = await this.database.db.execute<Pick<AuthorityRow, keyof AuthorityRow>>(
      authoritiesQuery(q, limit),
    );
    return [...rows];
  }
}
