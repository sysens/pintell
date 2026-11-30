import {
  consoleDocumentListQuerySchema,
  consoleNoticeListQuerySchema,
  consoleRequirementListQuerySchema,
  explorerProjectListQuerySchema,
} from '@pintell/contracts';
import { and, type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { listConditions as requirementConditions } from '../review/requirements.repository.js';
import { NOW } from '../testing/console-fakes.js';
import {
  documentListConditions,
  focusProjectCondition,
  projectListConditions,
} from './explorer-conditions.js';
import { noticeListConditions } from './notices.repository.js';

const dialect = new PgDialect({ casing: 'snake_case' });

function render(conditions: readonly SQL[]) {
  const where = and(...conditions);
  return where === undefined ? { sql: '', params: [] } : dialect.sqlToQuery(where);
}

describe('explorer project conditions', () => {
  it('narrows the focus scope to projects with an open opportunity in the group', () => {
    const query = dialect.sqlToQuery(focusProjectCondition(NOW, ['Uzbekistan', 'Kazakhstan']));
    expect(query.sql).toMatch(
      /^"notices"\."project_id" in \(select "notices"\."project_id" from "notices" where "notices"\."project_id" is not null and \(+"notices"\."notice_type" in/,
    );
    // A notice the bank withdrew is no opportunity (docs/MIRROR.md, "Deletes").
    expect(query.sql).toContain('"notices"."upstream_deleted_at" is null');
    expect(query.sql).toContain('"notices"."deadline_at" >= $');
    // Nor one its issuer closed before the deadline (the feed's lifecycle).
    expect(query.sql).toContain(
      `not (lower(btrim(coalesce("notices"."notice_status", ''))) in ('closed', 'cancelled'))`,
    );
    expect(query.sql).toContain('"notices"."countries" && ');
    expect(query.params).toContain('Kazakhstan');
  });

  it('puts no country bound on an unknown focus group', () => {
    const query = dialect.sqlToQuery(focusProjectCondition(NOW, null));
    expect(query.sql).toContain('and true)');
    expect(query.sql).not.toContain('"notices"."country" in');
  });

  it('matches the project id, notice or project name and either country', () => {
    const query = render(
      projectListConditions(
        explorerProjectListQuerySchema.parse({ q: 'P17', country: 'Uzbekistan' }),
        null,
      ),
    );
    expect(query.sql).toContain('"notices"."project_id" is not null');
    expect(query.sql).toContain('"projects"."name" ilike');
    expect(query.sql).toContain('("notices"."country" = $4 or "projects"."country" = $5)');
    expect(query.params).toEqual(['%P17%', '%P17%', '%P17%', 'Uzbekistan', 'Uzbekistan']);
  });
});

describe('document list conditions', () => {
  it('filters by project through any linking notice, and by text layer', () => {
    const query = render(
      documentListConditions(
        consoleDocumentListQuerySchema.parse({ projectId: 'P176543', hasTextLayer: 'false' }),
      ),
    );
    expect(query.sql).toBe(
      '(exists (select 1 from "notice_documents" inner join "notices" on "notices"."id" = "notice_documents"."notice_id" where "notice_documents"."document_id" = "documents"."id" and "notices"."project_id" = $1) and "documents"."has_text_layer" = $2)',
    );
    expect(query.params).toEqual(['P176543', false]);
  });

  it('combines status, stage, notice and text filters', () => {
    const query = render(
      documentListConditions(
        consoleDocumentListQuerySchema.parse({
          status: 'fetched',
          stage: 'queued',
          noticeId: 'OP00312345',
          q: '50%',
        }),
      ),
    );
    expect(query.sql).toContain('"documents"."status" in ($1)');
    expect(query.sql).toContain('"notice_documents"."notice_id" = $5');
    expect(query.params).toContain('%50\\%%');
  });

  it('has no condition without filters', () => {
    expect(documentListConditions(consoleDocumentListQuerySchema.parse({}))).toEqual([]);
  });
});

describe('notice list conditions', () => {
  it('matches the upstream notice type and procurement method exactly', () => {
    const query = render(
      noticeListConditions(
        consoleNoticeListQuerySchema.parse({
          noticeType: 'Request for Expression of Interest',
          procurementMethod: 'QCBS',
        }),
        NOW,
      ),
    );
    expect(query.sql).toBe(
      '("notices"."notice_type" = $1 and "notices"."procurement_method_code" = $2)',
    );
    expect(query.params).toEqual(['Request for Expression of Interest', 'QCBS']);
  });
});

describe('requirement audit conditions', () => {
  it('filters on mandatory and on any of the joint-venture rules', () => {
    const query = render(
      requirementConditions(
        consoleRequirementListQuerySchema.parse({
          isMandatory: 'false',
          appliesTo: ['jv_each', 'jv_combined'],
        }),
      ),
    );
    expect(query.sql).toBe(
      '("requirements"."is_mandatory" = $1 and "requirements"."applies_to" in ($2, $3))',
    );
    expect(query.params).toEqual([false, 'jv_each', 'jv_combined']);
  });
});
