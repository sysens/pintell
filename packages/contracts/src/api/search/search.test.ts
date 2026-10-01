import { describe, expect, it } from 'vitest';

import { API_ROUTES } from '../routes/index.js';
import { chatAnswerSchema, chatMessageSchema, chatStreamBodySchema } from './chat.js';
import { searchBodySchema } from './search.js';

describe('searchBodySchema', () => {
  it('accepts the legacy subcategory and source filters', () => {
    expect(
      searchBodySchema.parse({
        query: 'audit firm',
        category: 'consulting',
        subcategory: 'audit',
        sourceType: 'document',
      }),
    ).toEqual({
      query: 'audit firm',
      category: 'consulting',
      subcategory: 'audit',
      sourceType: 'document',
      limit: 10,
    });
  });

  it('refuses a subcategory under a category that never carries one', () => {
    const parsed = searchBodySchema.safeParse({
      query: 'audit firm',
      category: 'construction',
      subcategory: 'audit',
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(['subcategory']);
    expect(searchBodySchema.safeParse({ query: 'audit', subcategory: 'audit' }).success).toBe(true);
  });

  it('refuses a source type that is not an indexed kind', () => {
    expect(searchBodySchema.safeParse({ query: 'bid', sourceType: 'record' }).success).toBe(false);
  });
});

describe('chat contracts', () => {
  const message = {
    id: 'msg_1',
    conversationId: 'conv_1',
    role: 'assistant',
    text: '',
    claims: [],
    sources: [],
    retrieval: 'hybrid',
    degradedReason: null,
    unsupportedClaims: 0,
    createdAt: '2026-09-24T10:00:00Z',
  };

  it('scopes a question to a sector', () => {
    expect(
      chatStreamBodySchema.parse({ question: ' Who won? ', locale: 'uz', category: 'it' }),
    ).toEqual({ question: 'Who won?', locale: 'uz', category: 'it' });
    expect(
      chatStreamBodySchema.safeParse({ question: 'Who won?', locale: 'uz', category: 'roads' })
        .success,
    ).toBe(false);
  });

  it('reads an answer without the unanswered reason, as an older API sends it', () => {
    expect(chatMessageSchema.parse(message).unanswered).toBeUndefined();
    expect(
      chatMessageSchema.parse({ ...message, unanswered: 'model_unavailable' }).unanswered,
    ).toBe('model_unavailable');
    expect(chatMessageSchema.safeParse({ ...message, unanswered: 'tired' }).success).toBe(false);
  });

  it('answers the non-streaming turn with the stored message and its thread', () => {
    const answer = chatAnswerSchema.parse({
      message,
      conversation: {
        id: 'conv_1',
        title: 'Who won?',
        noticeId: null,
        messageCount: 2,
        createdAt: '2026-09-24T10:00:00Z',
        updatedAt: '2026-09-24T10:00:00Z',
      },
    });
    expect(answer.conversation.id).toBe('conv_1');
    expect(API_ROUTES.chat.ask).toBe('/v1/chat');
  });
});
