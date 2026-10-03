import { Injectable } from '@nestjs/common';
import type { ChatRole, JsonValue, RetrievalMode } from '@pintell/contracts';
import { type DatabaseHandle, type Executor, qualified } from '@pintell/db';
import { chatConversations, chatMessages, notices } from '@pintell/db/schema';
import { and, desc, eq, inArray, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { Cursor } from '../member/cursor.js';

export interface ConversationRow {
  readonly id: string;
  readonly title: string | null;
  readonly noticeId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly lastMessageAt: Date;
  readonly messageCount: number;
}

export interface MessageRow {
  readonly id: string;
  readonly conversationId: string;
  readonly role: ChatRole;
  readonly text: string;
  readonly claims: JsonValue | null;
  readonly sources: JsonValue | null;
  readonly retrieval: RetrievalMode | null;
  readonly degradedReason: string | null;
  readonly unsupportedClaims: number;
  readonly createdAt: Date;
}

export interface AnswerWrite {
  readonly text: string;
  readonly claims: JsonValue;
  readonly sources: JsonValue;
  readonly retrieval: RetrievalMode | null;
  readonly degradedReason: string | null;
  readonly unsupportedClaims: number;
  readonly model: string | null;
  readonly routeTier: string | null;
  readonly cacheTier: string | null;
  readonly promptVersion: string | null;
  readonly latencyMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface TurnWrite {
  /** Null starts a conversation named `title`. */
  readonly conversationId: string | null;
  readonly userId: string;
  readonly organizationId: string;
  readonly noticeId: string | null;
  readonly title: string;
  readonly question: string;
  readonly askedAt: Date;
  readonly answeredAt: Date;
  readonly answer: AnswerWrite;
}

const messageCount =
  sql<number>`(select count(*) from ${chatMessages} where ${chatMessages.conversationId} = ${qualified(chatConversations.id)})`.mapWith(
    Number,
  );

const conversationColumns = {
  id: chatConversations.id,
  title: chatConversations.title,
  noticeId: chatConversations.noticeId,
  createdAt: chatConversations.createdAt,
  updatedAt: chatConversations.updatedAt,
  lastMessageAt: chatConversations.lastMessageAt,
  messageCount,
};

const messageColumns = {
  id: chatMessages.id,
  conversationId: chatMessages.conversationId,
  role: chatMessages.role,
  text: chatMessages.text,
  claims: chatMessages.claims,
  sources: chatMessages.sources,
  retrieval: chatMessages.retrieval,
  degradedReason: chatMessages.degradedReason,
  unsupportedClaims: chatMessages.unsupportedClaims,
  createdAt: chatMessages.createdAt,
};

/** Owned by the user inside the organization: the only way a conversation is ever addressed. */
function owned(id: string, userId: string, organizationId: string): SQL | undefined {
  return and(
    eq(chatConversations.id, id),
    eq(chatConversations.userId, userId),
    eq(chatConversations.organizationId, organizationId),
  );
}

/**
 * Conversations one user keeps inside one organization (legacy
 * `MAX_CONVERSATIONS`). A cap rather than unbounded growth: "keep everything
 * forever" is a decision nobody makes on purpose.
 */
export const MAX_CONVERSATIONS = 100;

/**
 * Deletes the owner's threads beyond the cap, least recently spoken to first
 * (the rail's own order); their messages go with them. Exported for tests.
 */
export function buildPruneConversations(tx: Executor, userId: string, organizationId: string) {
  const surplus = tx
    .select({ id: chatConversations.id })
    .from(chatConversations)
    .where(
      and(
        eq(chatConversations.userId, userId),
        eq(chatConversations.organizationId, organizationId),
      ),
    )
    .orderBy(desc(chatConversations.lastMessageAt), desc(chatConversations.id))
    .offset(MAX_CONVERSATIONS);
  return tx
    .delete(chatConversations)
    .where(inArray(chatConversations.id, surplus))
    .returning({ id: chatConversations.id });
}

@Injectable()
export class ConversationsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async noticeExists(noticeId: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ id: notices.id })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row !== undefined;
  }

  /** Most recently spoken to first; one row more than `limit` tells whether a next page exists. */
  list(
    userId: string,
    organizationId: string,
    options: { readonly noticeId?: string; readonly cursor: Cursor | null; readonly limit: number },
  ): Promise<ConversationRow[]> {
    const { cursor } = options;
    return this.database.db
      .select(conversationColumns)
      .from(chatConversations)
      .where(
        and(
          eq(chatConversations.userId, userId),
          eq(chatConversations.organizationId, organizationId),
          options.noticeId === undefined
            ? undefined
            : eq(chatConversations.noticeId, options.noticeId),
          cursor === null
            ? undefined
            : sql`(${chatConversations.lastMessageAt}, ${chatConversations.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`,
        ),
      )
      .orderBy(desc(chatConversations.lastMessageAt), desc(chatConversations.id))
      .limit(options.limit + 1);
  }

  async find(id: string, userId: string, organizationId: string): Promise<ConversationRow | null> {
    const [row] = await this.database.db
      .select(conversationColumns)
      .from(chatConversations)
      .where(owned(id, userId, organizationId))
      .limit(1);
    return row ?? null;
  }

  async rename(
    id: string,
    userId: string,
    organizationId: string,
    title: string,
  ): Promise<ConversationRow | null> {
    const [row] = await this.database.db
      .update(chatConversations)
      .set({ title })
      .where(owned(id, userId, organizationId))
      .returning({ id: chatConversations.id });
    return row === undefined ? null : this.find(row.id, userId, organizationId);
  }

  async remove(id: string, userId: string, organizationId: string): Promise<boolean> {
    const rows = await this.database.db
      .delete(chatConversations)
      .where(owned(id, userId, organizationId))
      .returning({ id: chatConversations.id });
    return rows.length > 0;
  }

  /** Newest first, `limit + 1` rows; the caller reverses a page into reading order. */
  messages(conversationId: string, cursor: Cursor | null, limit: number): Promise<MessageRow[]> {
    return this.database.db
      .select(messageColumns)
      .from(chatMessages)
      .where(
        and(
          eq(chatMessages.conversationId, conversationId),
          cursor === null
            ? undefined
            : sql`(${chatMessages.createdAt}, ${chatMessages.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`,
        ),
      )
      .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
      .limit(limit + 1);
  }

  /** The last `turns` messages in reading order, for the model's history. */
  async history(
    conversationId: string,
    turns: number,
  ): Promise<{ role: ChatRole; text: string }[]> {
    const rows = await this.database.db
      .select({ role: chatMessages.role, text: chatMessages.text })
      .from(chatMessages)
      .where(eq(chatMessages.conversationId, conversationId))
      .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
      .limit(turns);
    return rows.reverse();
  }

  /**
   * The question and its answer in one transaction, opened after the model
   * call has finished (never across it). A new conversation is created here
   * and the owner's oldest beyond `MAX_CONVERSATIONS` are pruned with it; an
   * existing one must still belong to the user.
   */
  persistTurn(turn: TurnWrite): Promise<{ conversation: ConversationRow; message: MessageRow }> {
    return this.database.db.transaction(async (tx) => {
      const conversationId = await this.openConversation(turn, tx);
      if (turn.conversationId === null) {
        await buildPruneConversations(tx, turn.userId, turn.organizationId);
      }
      await tx.insert(chatMessages).values({
        conversationId,
        role: 'user',
        text: turn.question,
        createdAt: turn.askedAt,
      });
      const [message] = await tx
        .insert(chatMessages)
        .values({ conversationId, role: 'assistant', createdAt: turn.answeredAt, ...turn.answer })
        .returning(messageColumns);
      const [conversation] = await tx
        .select(conversationColumns)
        .from(chatConversations)
        .where(eq(chatConversations.id, conversationId));
      if (message === undefined || conversation === undefined) {
        throw new Error('The chat turn was not stored');
      }
      return { conversation, message };
    });
  }

  private async openConversation(turn: TurnWrite, tx: Executor): Promise<string> {
    if (turn.conversationId === null) {
      const [created] = await tx
        .insert(chatConversations)
        .values({
          userId: turn.userId,
          organizationId: turn.organizationId,
          noticeId: turn.noticeId,
          title: turn.title,
          lastMessageAt: turn.answeredAt,
        })
        .returning({ id: chatConversations.id });
      if (created === undefined) {
        throw new Error('The conversation was not created');
      }
      return created.id;
    }
    const [touched] = await tx
      .update(chatConversations)
      .set({ lastMessageAt: turn.answeredAt })
      .where(owned(turn.conversationId, turn.userId, turn.organizationId))
      .returning({ id: chatConversations.id });
    if (touched === undefined) {
      throw new ConversationGoneError();
    }
    return touched.id;
  }
}

/** The conversation was deleted while its answer was being written. */
export class ConversationGoneError extends Error {
  override readonly name = 'ConversationGoneError';

  constructor() {
    super('The conversation no longer exists');
  }
}
