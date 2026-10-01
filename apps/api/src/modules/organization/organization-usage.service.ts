import { Injectable } from '@nestjs/common';
import type { OrganizationUsage } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  chatConversations,
  chatMessages,
  organizationMembers,
  tokenUsage,
  users,
} from '@pintell/db/schema';
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { periodEnd, TokenQuotaService } from '../../infrastructure/quota/token-quota.service.js';

const HISTORY_PERIODS = 12;

function periodStart(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
}

/**
 * `GET /v1/organization/usage` (L-40, L-51): the allowance, twelve months of
 * settled spend, and this month per member. Per-member figures come from the
 * itemised assistant turns (cache hits cost nothing and are not counted).
 */
@Injectable()
export class OrganizationUsageService {
  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    private readonly quota: TokenQuotaService,
  ) {}

  async usage(organizationId: string, at: Date = new Date()): Promise<OrganizationUsage> {
    const [quota, history, byMember] = await Promise.all([
      this.quota.getQuota(organizationId, at),
      this.history(organizationId),
      this.byMember(organizationId, periodStart(at), periodEnd(at)),
    ]);
    return { quota, history, byMember };
  }

  private async history(organizationId: string): Promise<OrganizationUsage['history']> {
    const rows = await this.database.db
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
      .limit(HISTORY_PERIODS);
    return rows;
  }

  private async byMember(
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<OrganizationUsage['byMember']> {
    const spent = sql`${chatMessages.inputTokens} + ${chatMessages.outputTokens}`;
    const totalTokens = sql<number>`coalesce(sum(${spent}), 0)`.mapWith(Number);
    const rows = await this.database.db
      .select({
        userId: organizationMembers.userId,
        name: users.fullName,
        requests: sql<number>`count(${chatMessages.id}) filter (where ${spent} > 0)`.mapWith(
          Number,
        ),
        totalTokens,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .leftJoin(
        chatConversations,
        and(
          eq(chatConversations.organizationId, organizationMembers.organizationId),
          eq(chatConversations.userId, organizationMembers.userId),
        ),
      )
      .leftJoin(
        chatMessages,
        and(
          eq(chatMessages.conversationId, chatConversations.id),
          eq(chatMessages.role, 'assistant'),
          gte(chatMessages.createdAt, from),
          lt(chatMessages.createdAt, to),
        ),
      )
      .where(eq(organizationMembers.organizationId, organizationId))
      .groupBy(organizationMembers.userId, users.fullName)
      .orderBy(desc(totalTokens));
    return rows;
  }
}
