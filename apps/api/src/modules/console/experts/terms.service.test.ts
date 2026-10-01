import { expertListQuerySchema } from '@pintell/contracts';
import { and } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { actor, AuditRecorder, FakeTransactions } from '../testing/console-fakes.js';
import { expertFilterConditions } from './expert-filters.js';
import type { RoleNames, TermRow } from './terms.repository.js';
import { roleForJob, type TermStore, TermsService } from './terms.service.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const TERM = '88888888-8888-4888-8888-888888888888';

const ROLES: RoleNames[] = [
  {
    slug: 'team-leader',
    nameEn: 'Team Leader / Project Director',
    nameUz: 'Jamoa rahbari',
    nameRu: 'Руководитель группы',
  },
];

function setup(existing: TermRow[] = []) {
  const rows = [...existing];
  const searched: { key: string | null; limit: number }[] = [];
  const looked: string[][] = [];
  const transactions = new FakeTransactions();
  const store: TermStore = {
    transaction: transactions.run,
    search: (_kind, key, limit) => {
      searched.push({ key, limit });
      return Promise.resolve(rows);
    },
    byIds: (kind, ids) => {
      looked.push([...ids]);
      return Promise.resolve(rows.filter((row) => row.kind === kind && ids.includes(row.id)));
    },
    findByKey: (kind, key) =>
      Promise.resolve(
        rows.find((row) => row.kind === kind && row.name.toLowerCase() === key) ?? null,
      ),
    insert: (values) => {
      if (
        rows.some(
          (row) => row.kind === values.kind && row.name.toLowerCase() === values.normalizedName,
        )
      ) {
        return Promise.resolve(null);
      }
      const id = `t${String(rows.length + 1)}0000000-0000-4000-8000-000000000000`.slice(0, 36);
      rows.push({ id, kind: values.kind, name: values.name, usage: 0 });
      return Promise.resolve(id);
    },
    roles: () => Promise.resolve(ROLES),
  };
  const audit = new AuditRecorder();
  return { service: new TermsService(store, audit), audit, rows, searched, looked };
}

describe('TermsService.getOrCreate', () => {
  it('creates a new value with its spacing tidied, audited, and files a job under its role', async () => {
    const { service, audit } = setup();
    const result = await service.getOrCreate({ kind: 'job', name: '  Project   Director ' }, actor);
    expect(result).toMatchObject({
      created: true,
      term: { name: 'Project Director', kind: 'job' },
    });
    expect(audit.entries[0]).toMatchObject({
      action: 'term.create',
      metadata: { kind: 'job', name: 'Project Director', roleSlug: 'team-leader' },
    });
  });

  it('returns the existing value for the same folded name, without an audit row', async () => {
    const { service, audit } = setup([{ id: TERM, kind: 'skill', name: 'gis', usage: 4 }]);
    const result = await service.getOrCreate({ kind: 'skill', name: 'GIS' }, actor);
    expect(result).toEqual({
      created: false,
      term: { id: TERM, kind: 'skill', name: 'gis', usage: 4 },
    });
    expect(audit.entries).toEqual([]);
  });

  it('refuses a name with nothing in it', async () => {
    const { service } = setup();
    await expect(service.getOrCreate({ kind: 'skill', name: '   ' }, actor)).rejects.toMatchObject({
      code: 'invalid',
      fields: [{ path: 'name', code: 'too_small' }],
    });
  });
});

describe('roleForJob', () => {
  it('matches any alias of a role in any language, folded', () => {
    expect(roleForJob('project director', ROLES)).toBe('team-leader');
    expect(roleForJob('jamoa rahbari', ROLES)).toBe('team-leader');
    expect(roleForJob('accountant', ROLES)).toBeNull();
  });
});

describe('TermsService.list', () => {
  it('names chosen values by id whatever their use, ignoring ids no term can have', async () => {
    const { service, looked, searched } = setup([
      { id: TERM, kind: 'organization', name: 'Asian Development Bank', usage: 0 },
    ]);
    const response = await service.list({
      kind: 'organization',
      id: [TERM, 'not-a-uuid'],
      q: 'ignored',
      limit: 30,
    });
    expect(response.items.map((term) => term.name)).toEqual(['Asian Development Bank']);
    expect(looked).toEqual([[TERM]]);
    expect(searched).toEqual([]);
  });

  it('searches on the folded text, and lists the most used without one', async () => {
    const { service, searched } = setup();
    await service.list({ kind: 'skill', q: '  Water   SUPPLY ', limit: 10 });
    await service.list({ kind: 'skill', limit: 30 });
    expect(searched).toEqual([
      { key: 'water supply', limit: 10 },
      { key: null, limit: 30 },
    ]);
  });
});

describe('console expert list filters', () => {
  function rendered(filters: Record<string, string | string[]>) {
    const where = and(...expertFilterConditions(expertListQuerySchema.parse(filters)));
    return where === undefined ? { sql: '', params: [] } : dialect.sqlToQuery(where);
  }

  it('matches a job on the profile or in the experience history', () => {
    const query = rendered({ job: TERM });
    expect(query.sql).toContain('"expert_term_links"."term_id" in ($1)');
    expect(query.sql).toContain('"expert_experiences"."job_term_id" in ($2)');
  });

  it('needs every search word somewhere on the profile, beyond the name and summary', () => {
    const query = rendered({ q: 'water engineer' });
    expect(query.sql.match(/"experts"\."about" ilike/g)).toHaveLength(2);
    expect(query.sql).toContain('"expert_experiences"."information_html" ilike');
    expect(query.params).toContain('%engineer%');
  });

  it('reads minimum experience as the span of dated experience, in days', () => {
    const query = rendered({ minExperienceYears: '10' });
    expect(query.sql).toContain('max(coalesce("expert_experiences"."end_date", current_date))');
    expect(query.params).toContain(3653);
  });
});
