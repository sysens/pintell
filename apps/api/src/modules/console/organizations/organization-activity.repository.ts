import { Injectable } from '@nestjs/common';
import type { OrganizationRole, Plan } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  chatConversations,
  chatMessages,
  organizationMembers,
  quotaPolicy,
  tokenUsage,
  users,
} from '@pintell/db/schema';
import { and, asc, desc, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import type { StreamPosition } from '../shared/cursor.js';
import { selectVendorProfile, type VendorProfileRow } from './vendor-profile.js';

const USAGE_PERIODS = 12;

export interface MemberRow {
  readonly userId: string;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly role: OrganizationRole;
  readonly joinedAt: Date;
  readonly lastSeenAt: Date | null;
}

export interface UsageRow {
  readonly period: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly totalTokens: number;
  readonly requests: number;
}

export interface QuestionRow {
  readonly id: string;
  readonly conversationId: string;
  readonly conversationTitle: string | null;
  readonly userId: string | null;
  readonly userName: string | null;
  readonly text: string;
  readonly createdAt: Date;
}

export interface AnswerRow {
  readonly questionId: string;
  readonly role: 'user' | 'assistant';
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly model: string | null;
}

export interface PolicyRow {
  readonly defaultMonthlyTokens: number;
  readonly planLimits: Partial<Record<Plan, number>>;
  readonly updatedAt: Date;
  readonly updatedById: string | null;
  readonly updatedByName: string | null;
}

const question = alias(chatMessages, 'question');
const following = alias(chatMessages, 'following');

/**
 * The questions (user turns) of an organization's threads, after a keyset
 * position of the newest-first stream. The position's instant is sent as ISO
 * text and cast: a raw Date parameter bypasses the column's encoder.
 */
export function questionFilter(organizationId: string, after: StreamPosition | null): SQL {
  const own = and(
    eq(chatConversations.organizationId, organizationId),
    eq(chatMessages.role, 'user'),
  );
  if (after === null) {
    return own ?? sql`false`;
  }
  return (
    and(
      own,
      sql`(${chatMessages.createdAt}, ${chatMessages.id}) < (${after.at.toISOString()}::timestamptz, ${after.id}::uuid)`,
    ) ?? sql`false`
  );
}

/** Members, spend, question history and the quota policy (L-40, L-51). */
@Injectable()
export class OrganizationActivityRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async members(organizationId: string): Promise<MemberRow[]> {
    return this.database.db
      .select({
        userId: organizationMembers.userId,
        fullName: users.fullName,
        email: users.email,
        role: organizationMembers.role,
        joinedAt: organizationMembers.createdAt,
        lastSeenAt: users.lastSeenAt,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), isNull(users.deletedAt)))
      .orderBy(asc(organizationMembers.createdAt), asc(organizationMembers.userId));
  }

  /** Newest period first, at most twelve. */
  async usage(organizationId: string): Promise<UsageRow[]> {
    return this.database.db
      .select({
        period: tokenUsage.period,
        inputTokens: tokenUsage.inputTokens,
        outputTokens: tokenUsage.outputTokens,
        totalTokens: tokenUsage.usedTokens,
        requests: tokenUsage.requests,
      })
      .from(tokenUsage)
      .where(eq(tokenUsage.organizationId, organizationId))
      .orderBy(desc(tokenUsage.period))
      .limit(USAGE_PERIODS);
  }

  /** Questions (user turns) of the organization's threads, newest first, `limit` rows. */
  async questions(
    organizationId: string,
    after: StreamPosition | null,
    limit: number,
  ): Promise<QuestionRow[]> {
    return this.database.db
      .select({
        id: chatMessages.id,
        conversationId: chatMessages.conversationId,
        conversationTitle: chatConversations.title,
        userId: chatConversations.userId,
        userName: users.fullName,
        text: chatMessages.text,
        createdAt: chatMessages.createdAt,
      })
      .from(chatMessages)
      .innerJoin(chatConversations, eq(chatConversations.id, chatMessages.conversationId))
      .leftJoin(users, eq(users.id, chatConversations.userId))
      .where(questionFilter(organizationId, after))
      .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
      .limit(limit);
  }

  /**
   * The turn right after each question. An assistant turn there is its answer;
   * another question (or nothing) means the answer never came.
   */
  async nextTurns(questionIds: readonly string[]): Promise<AnswerRow[]> {
    if (questionIds.length === 0) {
      return [];
    }
    return this.database.db
      .selectDistinctOn([question.id], {
        questionId: question.id,
        role: following.role,
        inputTokens: following.inputTokens,
        outputTokens: following.outputTokens,
        model: following.model,
      })
      .from(question)
      .innerJoin(
        following,
        and(
          eq(following.conversationId, question.conversationId),
          sql`(${following.createdAt}, ${following.id}) > (${question.createdAt}, ${question.id})`,
        ),
      )
      .where(inArray(question.id, [...questionIds]))
      .orderBy(question.id, asc(following.createdAt), asc(following.id));
  }

  async policy(): Promise<PolicyRow | null> {
    const [row] = await this.database.db
      .select({
        defaultMonthlyTokens: quotaPolicy.defaultMonthlyTokens,
        planLimits: quotaPolicy.planLimits,
        updatedAt: quotaPolicy.updatedAt,
        updatedById: users.id,
        updatedByName: users.fullName,
      })
      .from(quotaPolicy)
      .leftJoin(users, eq(users.id, quotaPolicy.updatedByUserId))
      .where(eq(quotaPolicy.id, 1))
      .limit(1);
    return row ?? null;
  }

  vendorProfile(organizationId: string): Promise<VendorProfileRow | null> {
    return selectVendorProfile(this.database.db, organizationId);
  }

  /** Upserts the singleton row (a fresh database may not have run the seed yet). */
  async savePolicy(
    planLimits: Record<Plan, number>,
    updatedByUserId: string,
    executor: Executor,
  ): Promise<void> {
    await executor
      .insert(quotaPolicy)
      .values({ id: 1, planLimits, updatedByUserId })
      .onConflictDoUpdate({
        target: quotaPolicy.id,
        set: { planLimits, updatedByUserId, updatedAt: new Date() },
      });
  }
}
