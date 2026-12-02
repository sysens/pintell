import type { ChatRecord } from '@pintell/ai/chat';
import {
  type ChatClaim,
  chatClaimSchema,
  type ChatMessage,
  type ChatSource,
  chatSourceSchema,
  chatUnansweredReasonSchema,
  type Conversation,
  type JsonValue,
  retrievalDegradedReasonSchema,
} from '@pintell/contracts';
import { snippetOf } from '@pintell/search';
import { z } from 'zod';

import type { ConversationRow, MessageRow } from './conversations.repository.js';

/** A conversation title: the first question, on one line, cut at a word. */
export const TITLE_MAX_CHARS = 80;

export function titleFrom(question: string): string {
  const line = question.replace(/\s+/gu, ' ').trim();
  if (line.length <= TITLE_MAX_CHARS) {
    return line;
  }
  const cut = line.slice(0, TITLE_MAX_CHARS - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > TITLE_MAX_CHARS / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function toConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    title: row.title ?? '',
    noticeId: row.noticeId,
    messageCount: row.messageCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.lastMessageAt.toISOString(),
  };
}

const storedClaimsSchema = z.array(chatClaimSchema);
const storedSourcesSchema = z.array(chatSourceSchema);

/** A stored JSON list, or null when it no longer parses. */
function storedList<Item>(schema: z.ZodType<Item[]>, value: JsonValue | null): Item[] | null {
  if (value === null) {
    return [];
  }
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * A stored turn. Claims and sources were validated on write; a snapshot that
 * no longer parses (a shape from an older release) is shown without its
 * citations rather than failing the whole thread — `onInvalid` records it.
 */
export function toMessage(row: MessageRow, onInvalid: (id: string) => void): ChatMessage {
  const claims = storedList(storedClaimsSchema, row.claims);
  const sources = storedList(storedSourcesSchema, row.sources);
  if (claims === null || sources === null) {
    onInvalid(row.id);
  }
  const degraded = retrievalDegradedReasonSchema.safeParse(row.degradedReason);
  const unanswered = chatUnansweredReasonSchema.safeParse(row.degradedReason);
  const answer = row.role === 'assistant';
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    text: row.text,
    claims: answer ? (claims ?? []) : [],
    sources: answer ? (sources ?? []) : [],
    retrieval: row.retrieval,
    degradedReason: degraded.success ? degraded.data : null,
    unanswered: unanswered.success ? unanswered.data : null,
    unsupportedClaims: row.unsupportedClaims,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * A live database record as a cited source: it links to the tender (or the
 * list), or to the part of its page it speaks for — nothing to open.
 */
export function recordSource(record: ChatRecord, index: number): ChatSource {
  return {
    index,
    type: 'record',
    noticeId: record.noticeId,
    documentId: null,
    chunkId: null,
    title: record.title,
    page: null,
    snippet: snippetOf(record.content),
    citation: {
      kind: 'record',
      noticeId: record.noticeId,
      ...(record.section === undefined ? {} : { section: record.section }),
    },
  };
}

/** The answer as prose, for history replay and exports: its sentences joined. */
export function answerText(claims: readonly ChatClaim[]): string {
  return claims.map((claim) => claim.text).join(' ');
}
