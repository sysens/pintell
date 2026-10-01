import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../member/testing/stubs.js';
import { buildPruneConversations, MAX_CONVERSATIONS } from './conversations.repository.js';

describe('conversation cap', () => {
  // Built on the stub handle: toSQL() renders the statement without connecting.
  const query = buildPruneConversations(STUB_DATABASE.db, 'user_1', 'org_1').toSQL();

  it('keeps the legacy hundred threads per owner', () => {
    expect(MAX_CONVERSATIONS).toBe(100);
    expect(query.params).toEqual(expect.arrayContaining(['user_1', 'org_1', MAX_CONVERSATIONS]));
  });

  it('deletes only the owner’s threads beyond the cap, least recently spoken to first', () => {
    expect(query.sql).toMatch(
      /^delete from "chat_conversations" where "chat_conversations"\."id" in \(select/,
    );
    expect(query.sql).toContain('"chat_conversations"."user_id" = $');
    expect(query.sql).toContain('"chat_conversations"."organization_id" = $');
    expect(query.sql).toContain(
      'order by "chat_conversations"."last_message_at" desc, "chat_conversations"."id" desc offset $',
    );
    expect(query.sql).not.toContain('limit');
  });
});
