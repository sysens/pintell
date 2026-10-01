import { Injectable } from '@nestjs/common';
import type {
  AccountType,
  ConsoleOrganizationListQuery,
  JsonObject,
  OrganizationKind,
  OrganizationStatus,
  Plan,
} from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  notifications,
  organizationMembers,
  organizations,
  tokenUsage,
  users,
} from '@pintell/db/schema';
import { and, asc, desc, eq, isNull, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, matchesText } from '../shared/sql.js';

export interface OrganizationRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly status: OrganizationStatus;
  readonly plan: Plan;
  readonly kind: OrganizationKind | null;
  readonly country: string | null;
  readonly memberCount: number;
  readonly tokenLimitOverride: number | null;
  readonly usedTokens: number;
  readonly requests: number;
  readonly createdAt: Date;
  readonly reviewedAt: Date | null;
  readonly reviewNote: string | null;
  readonly reviewerId: string | null;
  readonly reviewerName: string | null;
  readonly lastActiveAt: Date | null;
}

export interface OrganizationSummary {
  readonly total: number;
  readonly pending: number;
  readonly confirmed: number;
  readonly rejected: number;
  readonly tokensThisPeriod: number;
  readonly requestsThisPeriod: number;
}

export interface OrganizationChange {
  readonly status?: OrganizationStatus;
  readonly plan?: Plan;
  readonly tokenLimitOverride?: number | null;
  readonly reviewNote?: string | null;
  readonly reviewedByUserId?: string;
  readonly reviewedAt?: Date;
}

export interface MemberNotification {
  readonly type: string;
  readonly payload: JsonObject;
}

const reviewer = alias(users, 'reviewer');

/**
 * Organizations of one account type, derived from the kind as `accountTypeOf`
 * does: an expert is an individual; everything else, undeclared included, a company.
 */
export function accountTypeCondition(type: AccountType): SQL {
  if (type === 'expert') {
    return eq(organizations.kind, 'individual');
  }
  const company = or(isNull(organizations.kind), ne(organizations.kind, 'individual'));
  return company ?? sql`true`;
}

/** Vendor organizations as operators review them (L-42, L-51). Deleted ones are gone here. */
@Injectable()
export class OrganizationsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  private columns(period: string) {
    return {
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      status: organizations.status,
      plan: organizations.plan,
      kind: organizations.kind,
      country: organizations.country,
      memberCount:
        sql<number>`(select count(*) from ${organizationMembers} where ${organizationMembers.organizationId} = ${organizations.id})`.mapWith(
          Number,
        ),
      tokenLimitOverride: organizations.tokenLimitOverride,
      usedTokens:
        sql<number>`coalesce((select ${tokenUsage.usedTokens} from ${tokenUsage} where ${tokenUsage.organizationId} = ${organizations.id} and ${tokenUsage.period} = ${period}), 0)`.mapWith(
          Number,
        ),
      requests:
        sql<number>`coalesce((select ${tokenUsage.requests} from ${tokenUsage} where ${tokenUsage.organizationId} = ${organizations.id} and ${tokenUsage.period} = ${period}), 0)`.mapWith(
          Number,
        ),
      createdAt: organizations.createdAt,
      reviewedAt: organizations.reviewedAt,
      reviewNote: organizations.reviewNote,
      reviewerId: reviewer.id,
      reviewerName: reviewer.fullName,
      lastActiveAt: organizations.lastActiveAt,
    };
  }

  async list(
    query: ConsoleOrganizationListQuery,
    period: string,
  ): Promise<{ rows: OrganizationRow[]; total: number }> {
    const conditions: SQL[] = [isNull(organizations.deletedAt)];
    if (query.status !== undefined) {
      conditions.push(eq(organizations.status, query.status));
    }
    if (query.plan !== undefined) {
      conditions.push(eq(organizations.plan, query.plan));
    }
    if (query.accountType !== undefined) {
      conditions.push(accountTypeCondition(query.accountType));
    }
    if (query.q !== undefined) {
      const text = matchesText(query.q, [organizations.name, organizations.slug]);
      conditions.push(or(text, eq(organizations.id, query.q)) ?? text);
    }
    const where = and(...conditions);
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(this.columns(period))
        .from(organizations)
        .leftJoin(reviewer, eq(reviewer.id, organizations.reviewedByUserId))
        .where(where)
        // The review queue first: pending, newest first; then everyone else, newest first.
        .orderBy(
          sql`(${organizations.status} = 'pending') desc`,
          desc(organizations.createdAt),
          asc(organizations.id),
        )
        .limit(limit)
        .offset(offset),
      this.database.db.select({ count: countAll() }).from(organizations).where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  async summary(period: string): Promise<OrganizationSummary> {
    const [counts, usage] = await Promise.all([
      this.database.db
        .select({
          total: countAll(),
          pending: countAll(sql`${organizations.status} = 'pending'`),
          confirmed: countAll(sql`${organizations.status} = 'confirmed'`),
          rejected: countAll(sql`${organizations.status} = 'rejected'`),
        })
        .from(organizations)
        .where(isNull(organizations.deletedAt)),
      this.database.db
        .select({
          tokens: sql<number>`coalesce(sum(${tokenUsage.usedTokens}), 0)`.mapWith(Number),
          requests: sql<number>`coalesce(sum(${tokenUsage.requests}), 0)`.mapWith(Number),
        })
        .from(tokenUsage)
        .innerJoin(organizations, eq(organizations.id, tokenUsage.organizationId))
        .where(and(eq(tokenUsage.period, period), isNull(organizations.deletedAt))),
    ]);
    const count = counts[0];
    return {
      total: count?.total ?? 0,
      pending: count?.pending ?? 0,
      confirmed: count?.confirmed ?? 0,
      rejected: count?.rejected ?? 0,
      tokensThisPeriod: usage[0]?.tokens ?? 0,
      requestsThisPeriod: usage[0]?.requests ?? 0,
    };
  }

  async find(
    id: string,
    period: string,
    executor: Executor = this.database.db,
  ): Promise<OrganizationRow | null> {
    const [row] = await executor
      .select(this.columns(period))
      .from(organizations)
      .leftJoin(reviewer, eq(reviewer.id, organizations.reviewedByUserId))
      .where(and(eq(organizations.id, id), isNull(organizations.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async update(id: string, change: OrganizationChange, executor: Executor): Promise<void> {
    if (Object.keys(change).length === 0) {
      return;
    }
    await executor
      .update(organizations)
      .set(change)
      .where(and(eq(organizations.id, id), isNull(organizations.deletedAt)));
  }

  /** One in-app notification per member, in the transaction that made the decision. */
  async notifyMembers(
    organizationId: string,
    notification: MemberNotification,
    executor: Executor,
  ): Promise<number> {
    const members = await executor
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), isNull(users.deletedAt)));
    if (members.length === 0) {
      return 0;
    }
    await executor.insert(notifications).values(
      members.map((member) => ({
        userId: member.userId,
        organizationId,
        type: notification.type,
        payload: notification.payload,
      })),
    );
    return members.length;
  }
}
