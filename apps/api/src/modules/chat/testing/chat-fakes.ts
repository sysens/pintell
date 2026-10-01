import type { ChatRecord } from '@pintell/ai/chat';
import type { ChatStreamEvent } from '@pintell/contracts';
import {
  AnswerCache,
  type CachedAnswer,
  type CacheLookupInput,
  type CacheStoreInput,
  type CacheStoreResult,
  type ChatRecords,
  RecordSources,
  Retriever,
  type SearchHit,
  type SearchInput,
  type SearchResponse,
} from '@pintell/search';

import { STUB_DATABASE } from '../../member/testing/stubs.js';
import {
  type ConversationRow,
  ConversationsRepository,
  type MessageRow,
  type TurnWrite,
} from '../conversations.repository.js';

export function hit(id: string, noticeId: string, content: string): SearchHit {
  return {
    chunkId: id,
    sourceType: 'notice',
    noticeId,
    documentId: null,
    isPrivate: false,
    title: `Notice ${noticeId}`,
    content,
    snippet: content,
    page: null,
    charStart: 0,
    charEnd: content.length,
    located: true,
    headingPath: null,
    pdf: null,
    isAward: false,
    category: 'consulting',
    subcategory: null,
    tenderOpen: true,
    score: 1,
    similarity: null,
    ranks: { dense: null, lexical: 1 },
    matchedBy: ['lexical'],
  };
}

export class FakeRetriever extends Retriever {
  readonly inputs: SearchInput[] = [];
  response: SearchResponse = {
    hits: [],
    mode: 'lexical',
    degradedReason: 'embeddings_unavailable',
    failures: [],
    tookMs: 3,
  };

  constructor() {
    super(STUB_DATABASE.db);
  }

  override search(input: SearchInput): Promise<SearchResponse> {
    this.inputs.push(input);
    return Promise.resolve(this.response);
  }
}

export class FakeAnswerCache extends AnswerCache {
  hitWith: CachedAnswer | null = null;
  readonly lookups: CacheLookupInput[] = [];
  readonly stored: CacheStoreInput[] = [];

  constructor() {
    super(STUB_DATABASE.db);
  }

  override lookup(input: CacheLookupInput): Promise<CachedAnswer | null> {
    this.lookups.push(input);
    return Promise.resolve(this.hitWith);
  }

  override store(input: CacheStoreInput): Promise<CacheStoreResult> {
    this.stored.push(input);
    return Promise.resolve({ stored: false, reason: 'not_cacheable' });
  }
}

export class FakeRecords extends RecordSources {
  records: ChatRecord[] = [];

  constructor() {
    super(STUB_DATABASE.db, { countryGroup: null });
  }

  override forChat(): Promise<ChatRecords> {
    return Promise.resolve({ records: this.records, errors: [] });
  }
}

export class FakeConversations extends ConversationsRepository {
  readonly turns: TurnWrite[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override persistTurn(
    turn: TurnWrite,
  ): Promise<{ conversation: ConversationRow; message: MessageRow }> {
    this.turns.push(turn);
    const conversation: ConversationRow = {
      id: turn.conversationId ?? '44444444-4444-4444-8444-444444444444',
      title: turn.title,
      noticeId: turn.noticeId,
      createdAt: turn.askedAt,
      updatedAt: turn.answeredAt,
      lastMessageAt: turn.answeredAt,
      messageCount: 2,
    };
    const message: MessageRow = {
      id: '55555555-5555-4555-8555-555555555555',
      conversationId: conversation.id,
      role: 'assistant',
      text: turn.answer.text,
      claims: turn.answer.claims,
      sources: turn.answer.sources,
      retrieval: turn.answer.retrieval,
      degradedReason: turn.answer.degradedReason,
      unsupportedClaims: turn.answer.unsupportedClaims,
      createdAt: turn.answeredAt,
    };
    return Promise.resolve({ conversation, message });
  }
}

/** Every event of a stream, in order. */
export async function collect(events: AsyncIterable<ChatStreamEvent>): Promise<ChatStreamEvent[]> {
  const seen: ChatStreamEvent[] = [];
  for await (const event of events) {
    seen.push(event);
  }
  return seen;
}

/** Event names with stages spelled out: `stage:reading`, `sources`, `claim`, … */
export function names(events: readonly ChatStreamEvent[]): string[] {
  return events.map((event) =>
    event.event === 'stage' ? `stage:${event.data.stage}` : event.event,
  );
}
