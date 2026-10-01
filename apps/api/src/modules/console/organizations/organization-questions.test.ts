import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { NOW } from '../testing/console-fakes.js';
import { pendingOrganization } from '../testing/organization-fakes.js';
import { decodeCursor, encodeCursor } from '../shared/cursor.js';
import {
  type AnswerRow,
  type QuestionRow,
  questionFilter,
} from './organization-activity.repository.js';
import {
  type ActivityReads,
  type OrganizationReads,
  OrganizationsService,
} from './organizations.service.js';

const dialect = new PgDialect({ casing: 'snake_case' });
const Q1 = '11111111-1111-4111-8111-111111111111';
const Q2 = '22222222-2222-4222-8222-222222222222';
const Q3 = '33333333-3333-4333-8333-333333333333';

function question(id: string, minute: number): QuestionRow {
  return {
    id,
    conversationId: 'c0000000-0000-4000-8000-000000000000',
    conversationTitle: minute === 1 ? null : 'Turnover rules',
    userId: 'user_vendor',
    userName: 'Aziz',
    text: `Question ${String(minute)}`,
    createdAt: new Date(Date.UTC(2026, 8, 24, 9, minute)),
  };
}

function setup(questions: readonly QuestionRow[], answers: readonly AnswerRow[], exists = true) {
  const calls: { after: string | null; limit: number }[] = [];
  const organizations: OrganizationReads = {
    list: () => Promise.resolve({ rows: [], total: 0 }),
    summary: () => Promise.reject(new Error('not used')),
    find: () => Promise.resolve(exists ? pendingOrganization : null),
  };
  const activity: ActivityReads = {
    members: () => Promise.resolve([]),
    usage: () => Promise.resolve([]),
    policy: () => Promise.resolve(null),
    questions: (_id, after, limit) => {
      calls.push({ after: after === null ? null : after.id, limit });
      return Promise.resolve(questions.slice(0, limit));
    },
    nextTurns: (ids) =>
      Promise.resolve(answers.filter((answer) => ids.includes(answer.questionId))),
    vendorProfile: () => Promise.reject(new Error('not used')),
  };
  return { service: new OrganizationsService(organizations, activity), calls };
}

describe('OrganizationsService.questions', () => {
  it('pairs each question with the assistant turn that answered it', async () => {
    const { service } = setup(
      [question(Q3, 3), question(Q2, 2), question(Q1, 1)],
      [
        { questionId: Q3, role: 'assistant', inputTokens: 1200, outputTokens: 300, model: 'm' },
        { questionId: Q2, role: 'user', inputTokens: 0, outputTokens: 0, model: null },
      ],
    );
    const page = await service.questions('org_acme', { limit: 10 }, NOW);
    expect(page.items.map((item) => [item.id, item.inputTokens, item.model])).toEqual([
      [Q3, 1200, 'm'],
      // Another question followed, or nothing did: the answer never came.
      [Q2, null, null],
      [Q1, null, null],
    ]);
    expect(page.items[2]?.conversationTitle).toBe('');
    expect(page.nextCursor).toBeNull();
  });

  it('asks one row more than the page and points the cursor at the last one shown', async () => {
    const { service, calls } = setup([question(Q3, 3), question(Q2, 2), question(Q1, 1)], []);
    const page = await service.questions('org_acme', { limit: 2 }, NOW);
    expect(calls).toEqual([{ after: null, limit: 3 }]);
    expect(page.items.map((item) => item.id)).toEqual([Q3, Q2]);
    expect(decodeCursor(page.nextCursor ?? undefined)?.id).toBe(Q2);
  });

  it('continues after a cursor and refuses one that does not name a message', async () => {
    const { service, calls } = setup([question(Q1, 1)], []);
    const cursor = encodeCursor({ at: new Date('2026-09-24T09:02:00.000Z'), id: Q2 });
    await service.questions('org_acme', { limit: 5, cursor }, NOW);
    expect(calls[0]).toEqual({ after: Q2, limit: 6 });

    const foreign = encodeCursor({ at: new Date(), id: 'org_acme' });
    await expect(
      service.questions('org_acme', { limit: 5, cursor: foreign }, NOW),
    ).rejects.toMatchObject({ code: 'invalid', status: 400 });
  });

  it('is 404 for an organization that does not exist', async () => {
    const { service } = setup([], [], false);
    await expect(service.questions('org_gone', { limit: 5 }, NOW)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('questionFilter', () => {
  it('reads user turns of the organization only', () => {
    const query = dialect.sqlToQuery(questionFilter('org_acme', null));
    expect(query.sql).toBe(
      '("chat_conversations"."organization_id" = $1 and "chat_messages"."role" = $2)',
    );
    expect(query.params).toEqual(['org_acme', 'user']);
  });

  it('compares the keyset position as ISO text cast to timestamptz, never a raw Date', () => {
    const at = new Date('2026-09-24T09:02:00.000Z');
    const query = dialect.sqlToQuery(questionFilter('org_acme', { at, id: Q2 }));
    expect(query.sql).toContain(
      '("chat_messages"."created_at", "chat_messages"."id") < ($3::timestamptz, $4::uuid)',
    );
    expect(query.params).toEqual(['org_acme', 'user', '2026-09-24T09:02:00.000Z', Q2]);
  });
});
