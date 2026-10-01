import { z } from 'zod';

import { chatRoleSchema, localeSchema, retrievalModeSchema } from '../../enums/platform.js';
import {
  chatStageSchema,
  citationSourceTypeSchema,
  retrievalDegradedReasonSchema,
} from '../../enums/product.js';
import { tenderCategorySchema } from '../../enums/tenders.js';
import { cursorPageSchema, cursorQuerySchema } from '../../primitives/pagination.js';
import { idSchema, isoDateTimeSchema, noticeIdSchema, streamErrorSchema } from '../common.js';
import { citationSchema } from './search.js';

const indexSchema = z.number().int().nonnegative();

/**
 * Why an answer lists the passages found but no sentence written from them
 * (legacy `model_unavailable`): no model was available to write it. The
 * passages are still the reader's best lead, so they are returned rather
 * than a refusal.
 */
export const CHAT_UNANSWERED_REASONS = ['model_unavailable'] as const;
export const chatUnansweredReasonSchema = z.enum(CHAT_UNANSWERED_REASONS);
export type ChatUnansweredReason = z.infer<typeof chatUnansweredReasonSchema>;

/**
 * A passage an answer was written from. Stored with the message, so a badge on
 * a month-old answer opens the passage it opened then, even after re-indexing.
 */
export const chatSourceSchema = z.object({
  /** Position in the answer's source list; what claims refer to. */
  index: indexSchema,
  type: citationSourceTypeSchema,
  noticeId: noticeIdSchema.nullable(),
  documentId: idSchema.nullable(),
  chunkId: idSchema.nullable(),
  title: z.string(),
  page: z.number().int().min(1).nullable(),
  snippet: z.string(),
  citation: citationSchema,
});
export type ChatSource = z.infer<typeof chatSourceSchema>;

/**
 * One sentence of an answer and the passages behind it. Indexes are validated
 * server-side against the passages actually retrieved; a claim whose indexes
 * all failed validation is dropped (and counted in `unsupportedClaims`).
 */
export const chatClaimSchema = z.object({
  text: z.string().min(1),
  sourceIndexes: z.array(indexSchema).min(1),
});
export type ChatClaim = z.infer<typeof chatClaimSchema>;

/** One stored turn. User turns carry no claims or sources. */
export const chatMessageSchema = z.object({
  id: idSchema,
  conversationId: idSchema,
  role: chatRoleSchema,
  text: z.string(),
  claims: z.array(chatClaimSchema),
  sources: z.array(chatSourceSchema),
  retrieval: retrievalModeSchema.nullable(),
  degradedReason: retrievalDegradedReasonSchema.nullable(),
  /**
   * Set on an answer that carries sources but was never written. Optional so a
   * client parses answers from an API released before the field (absent = null).
   */
  unanswered: chatUnansweredReasonSchema.nullable().optional(),
  unsupportedClaims: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** A saved thread, as the sidebar lists it. */
export const conversationSchema = z.object({
  id: idSchema,
  /** Named by the first question; renamable. */
  title: z.string(),
  noticeId: noticeIdSchema.nullable(),
  messageCount: z.number().int().nonnegative(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type Conversation = z.infer<typeof conversationSchema>;

/**
 * `POST /v1/chat/stream` — answered with an SSE stream — and `POST /v1/chat`,
 * the same turn answered with its stored result once it is complete.
 */
export const chatStreamBodySchema = z.object({
  /** Continue a thread; omit to start one. */
  conversationId: idSchema.optional(),
  /** Scope retrieval to one tender. */
  noticeId: noticeIdSchema.optional(),
  /** Scope retrieval to one sector (legacy chat `category`); applies to this question only. */
  category: tenderCategorySchema.optional(),
  question: z.string().trim().min(1).max(2000),
  /** Answer language when the question's own language is ambiguous. */
  locale: localeSchema,
});
export type ChatStreamBody = z.infer<typeof chatStreamBodySchema>;

/** A finished turn: the stored answer and its thread (the stream's `answer`, `POST /v1/chat`). */
export const chatAnswerSchema = z.object({
  message: chatMessageSchema,
  conversation: conversationSchema,
});
export type ChatAnswer = z.infer<typeof chatAnswerSchema>;

/**
 * Events of the chat stream, in order: `stage` reports (any time), `sources`
 * before the first word, `draft`/`claim` while writing, then exactly one
 * terminal `answer` or `error`. A `draft` is the unfinished sentence at
 * `index` (replace, do not append) and carries no citations; the `claim` at
 * the same index replaces it when the sentence closes.
 */
export const chatStreamEventSchema = z.discriminatedUnion('event', [
  z.object({
    event: z.literal('stage'),
    data: z.object({
      stage: chatStageSchema,
      /** `reading`: passages actually selected. */
      sources: indexSchema.nullable(),
      /** `degraded`: why. */
      reason: retrievalDegradedReasonSchema.nullable(),
    }),
  }),
  z.object({ event: z.literal('sources'), data: z.object({ sources: z.array(chatSourceSchema) }) }),
  z.object({ event: z.literal('draft'), data: z.object({ index: indexSchema, text: z.string() }) }),
  z.object({
    event: z.literal('claim'),
    data: z.object({ index: indexSchema, claim: chatClaimSchema }),
  }),
  z.object({ event: z.literal('answer'), data: chatAnswerSchema }),
  z.object({ event: z.literal('error'), data: streamErrorSchema }),
]);
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
export type ChatStreamEventName = ChatStreamEvent['event'];

export const CHAT_STREAM_EVENTS: readonly ChatStreamEventName[] = [
  'stage',
  'sources',
  'draft',
  'claim',
  'answer',
  'error',
];
/** After one of these the server closes the stream. */
export const CHAT_TERMINAL_EVENTS: readonly ChatStreamEventName[] = ['answer', 'error'];

/** `GET /v1/chat/conversations` — most recently updated first. */
export const conversationListQuerySchema = cursorQuerySchema.extend({
  noticeId: noticeIdSchema.optional(),
});
export type ConversationListQuery = z.infer<typeof conversationListQuerySchema>;

export const conversationListResponseSchema = cursorPageSchema(conversationSchema);
export type ConversationListResponse = z.infer<typeof conversationListResponseSchema>;

/** `PATCH /v1/chat/conversations/:id` */
export const renameConversationBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
});
export type RenameConversationBody = z.infer<typeof renameConversationBodySchema>;

/**
 * `GET /v1/chat/conversations/:id/messages`. The first page holds the newest
 * messages; items inside a page are chronological (oldest first) so a page
 * can be prepended as-is; `nextCursor` walks towards older messages and is
 * null at the start of the thread. A cursor is anchored to a message, not an
 * offset, so turns added while scrolling back do not shift the page.
 */
export const conversationMessagesQuerySchema = cursorQuerySchema;
export type ConversationMessagesQuery = z.infer<typeof conversationMessagesQuerySchema>;

export const conversationMessagesResponseSchema = cursorPageSchema(chatMessageSchema);
export type ConversationMessagesResponse = z.infer<typeof conversationMessagesResponseSchema>;
