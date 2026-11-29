import { Injectable } from '@nestjs/common';
import { DEFAULT_HISTORY_POLICY } from '@pintell/ai/chat';
import type {
  ChatStreamBody,
  Conversation,
  ConversationListQuery,
  ConversationListResponse,
  ConversationMessagesQuery,
  ConversationMessagesResponse,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { isUuid } from '../member/active-organization.js';
import { decodeCursor, encodeCursor } from '../member/cursor.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { estimatePromptTokens, type PreparedTurn } from './chat-turn.js';
import { toConversation, toMessage } from './chat-view.js';
import { type ConversationRow, ConversationsRepository } from './conversations.repository.js';

/**
 * Conversations (L-38): owned by one user inside one organization, addressed
 * only through that ownership, and the checks a chat turn must pass before
 * its stream opens (conversation, notice).
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly conversations: ConversationsRepository,
    private readonly runtime: ModelRuntime,
    @InjectPinoLogger(ChatService.name) private readonly logger: LogSink,
  ) {}

  /**
   * Everything that can refuse the turn while the refusal can still be a JSON
   * response: an unknown conversation or notice (404). The allowance is not
   * checked here: a cached answer costs nothing, so an organization past its
   * quota may still get one, and the reservation waits for the model call.
   */
  async prepare(
    principal: Principal,
    organizationId: string,
    body: ChatStreamBody,
  ): Promise<PreparedTurn> {
    const askedAt = new Date();
    let conversation: ConversationRow | null = null;
    if (body.conversationId !== undefined) {
      conversation = await this.owned(body.conversationId, principal.userId, organizationId);
    }
    const noticeId = conversation === null ? (body.noticeId ?? null) : conversation.noticeId;
    if (
      conversation === null &&
      noticeId !== null &&
      !(await this.conversations.noticeExists(noticeId))
    ) {
      throw notFound('The tender does not exist.');
    }
    const history =
      conversation === null
        ? []
        : await this.conversations.history(conversation.id, DEFAULT_HISTORY_POLICY.maxTurns);
    return {
      userId: principal.userId,
      organizationId,
      body,
      noticeId,
      conversation,
      history,
      client: this.runtime.claude,
      promptTokens: estimatePromptTokens(body.question, history),
      askedAt,
    };
  }

  async list(
    principal: Principal,
    organizationId: string,
    query: ConversationListQuery,
  ): Promise<ConversationListResponse> {
    const rows = await this.conversations.list(principal.userId, organizationId, {
      ...(query.noticeId === undefined ? {} : { noticeId: query.noticeId }),
      cursor: decodeCursor(query.cursor),
      limit: query.limit,
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map(toConversation),
      nextCursor:
        rows.length > query.limit && last !== undefined
          ? // Stamped from a JS date on every turn, so milliseconds are the whole instant.
            encodeCursor({ at: last.lastMessageAt.toISOString(), id: last.id })
          : null,
    };
  }

  async get(principal: Principal, organizationId: string, id: string): Promise<Conversation> {
    return toConversation(await this.owned(id, principal.userId, organizationId));
  }

  async rename(
    principal: Principal,
    organizationId: string,
    id: string,
    title: string,
  ): Promise<Conversation> {
    const row = isUuid(id)
      ? await this.conversations.rename(id, principal.userId, organizationId, title)
      : null;
    if (row === null) {
      throw notFound();
    }
    return toConversation(row);
  }

  async remove(principal: Principal, organizationId: string, id: string): Promise<void> {
    const removed = isUuid(id)
      ? await this.conversations.remove(id, principal.userId, organizationId)
      : false;
    if (!removed) {
      throw notFound();
    }
  }

  /**
   * The newest page first; inside a page oldest first, so it can be prepended
   * as-is. `nextCursor` walks back towards the start of the thread, anchored
   * to a message rather than an offset.
   */
  async messages(
    principal: Principal,
    organizationId: string,
    id: string,
    query: ConversationMessagesQuery,
  ): Promise<ConversationMessagesResponse> {
    const conversation = await this.owned(id, principal.userId, organizationId);
    const rows = await this.conversations.messages(
      conversation.id,
      decodeCursor(query.cursor),
      query.limit,
    );
    const page = rows.slice(0, query.limit);
    const oldest = page.at(-1);
    return {
      items: page.reverse().map((row) =>
        toMessage(row, (messageId) => {
          this.logger.warn(
            { messageId },
            'stored chat message no longer parses; shown without citations',
          );
        }),
      ),
      nextCursor:
        rows.length > query.limit && oldest !== undefined
          ? encodeCursor({ at: oldest.createdAt.toISOString(), id: oldest.id })
          : null,
    };
  }

  private async owned(
    id: string,
    userId: string,
    organizationId: string,
  ): Promise<ConversationRow> {
    const row = isUuid(id) ? await this.conversations.find(id, userId, organizationId) : null;
    if (row === null) {
      throw notFound();
    }
    return row;
  }
}
