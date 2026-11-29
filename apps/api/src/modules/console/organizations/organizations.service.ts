import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsoleOrganization,
  type ConsoleOrganizationDetail,
  type ConsoleOrganizationListQuery,
  type ConsoleOrganizationListResponse,
  type ConsoleVendorProfile,
  type OrganizationQuestionsQuery,
  type OrganizationQuestionsResponse,
  planSchema,
} from '@pintell/contracts';
import { type QuotaPolicyLimits, resolveTokenLimit, usagePeriod } from '@pintell/db';
import { z } from 'zod';

import { notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import { cursorPage, decodeCursor } from '../shared/cursor.js';
import { invalidField } from '../shared/errors.js';
import {
  type AnswerRow,
  OrganizationActivityRepository,
  type PolicyRow,
} from './organization-activity.repository.js';
import { type OrganizationRow, OrganizationsRepository } from './organizations.repository.js';
import { toConsoleVendorProfile } from './vendor-profile.js';

/** Seed default (legacy CHAT_MONTHLY_TOKEN_LIMIT) when the policy row is missing. */
export const FALLBACK_MONTHLY_TOKENS = 500_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_EMAIL_CHARS = 320;

/** JSONB is validated on read: a malformed limit must not become NaN arithmetic. */
export const planLimitsSchema = z.partialRecord(planSchema, z.number().int().nonnegative());

export function policyLimits(row: PolicyRow | null): QuotaPolicyLimits {
  if (row === null) {
    return { defaultMonthlyTokens: FALLBACK_MONTHLY_TOKENS, planLimits: {} };
  }
  return {
    defaultMonthlyTokens: row.defaultMonthlyTokens,
    planLimits: planLimitsSchema.parse(row.planLimits),
  };
}

export function toConsoleOrganization(
  row: OrganizationRow,
  policy: QuotaPolicyLimits,
): ConsoleOrganization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    plan: row.plan,
    kind: row.kind,
    country: row.country,
    memberCount: row.memberCount,
    tokenLimitOverride: row.tokenLimitOverride,
    effectiveLimit: resolveTokenLimit(
      { plan: row.plan, tokenLimitOverride: row.tokenLimitOverride },
      policy,
    ),
    usedTokens: Math.max(0, row.usedTokens),
    requests: Math.max(0, row.requests),
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedBy: row.reviewerId === null ? null : { id: row.reviewerId, name: row.reviewerName },
    lastActiveAt: row.lastActiveAt?.toISOString() ?? null,
  };
}

/** Pairs each question with the turn that followed it: an assistant turn is its answer. */
function answerOf(answers: ReadonlyMap<string, AnswerRow>, questionId: string) {
  const next = answers.get(questionId);
  if (next?.role !== 'assistant') {
    return { inputTokens: null, outputTokens: null, model: null };
  }
  return { inputTokens: next.inputTokens, outputTokens: next.outputTokens, model: next.model };
}

export type OrganizationReads = Pick<OrganizationsRepository, 'list' | 'summary' | 'find'>;
export type ActivityReads = Pick<
  OrganizationActivityRepository,
  'members' | 'usage' | 'policy' | 'questions' | 'nextTurns' | 'vendorProfile'
>;

/** Organization list, detail, declared profile and question history (L-28, L-51). */
@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(OrganizationsRepository) private readonly organizations: OrganizationReads,
    @Inject(OrganizationActivityRepository) private readonly activity: ActivityReads,
  ) {}

  async list(
    query: ConsoleOrganizationListQuery,
    now: Date = new Date(),
  ): Promise<ConsoleOrganizationListResponse> {
    const period = usagePeriod(now);
    const [{ rows, total }, summary, policy] = await Promise.all([
      this.organizations.list(query, period),
      this.organizations.summary(period),
      this.activity.policy(),
    ]);
    const limits = policyLimits(policy);
    const page = buildPage(
      rows.map((row) => toConsoleOrganization(row, limits)),
      query,
      { total, isEstimate: false },
    );
    return { ...page, summary: { ...summary, period } };
  }

  async detail(id: string, now: Date = new Date()): Promise<ConsoleOrganizationDetail> {
    const period = usagePeriod(now);
    const [row, members, usage, policy] = await Promise.all([
      this.organizations.find(id, period),
      this.activity.members(id),
      this.activity.usage(id),
      this.activity.policy(),
    ]);
    if (row === null) {
      throw notFound('The organization does not exist.');
    }
    return {
      ...toConsoleOrganization(row, policyLimits(policy)),
      reviewNote: row.reviewNote,
      members: members.map((member) => ({
        userId: member.userId,
        fullName: member.fullName,
        email: member.email === null ? null : member.email.slice(0, MAX_EMAIL_CHARS),
        role: member.role,
        joinedAt: member.joinedAt.toISOString(),
        lastSeenAt: member.lastSeenAt?.toISOString() ?? null,
      })),
      usage: usage.map((entry) => ({
        period: entry.period,
        inputTokens: entry.inputTokens,
        outputTokens: entry.outputTokens,
        totalTokens: entry.totalTokens,
        requests: entry.requests,
      })),
    };
  }

  /** What the organization declares about itself, read-only. */
  async vendorProfile(id: string): Promise<ConsoleVendorProfile> {
    const row = await this.activity.vendorProfile(id);
    if (row === null) {
      throw notFound('The organization does not exist.');
    }
    return toConsoleVendorProfile(row);
  }

  /** Newest first, keyset-paged on (created_at, id) of the question. */
  async questions(
    id: string,
    query: OrganizationQuestionsQuery,
    now: Date = new Date(),
  ): Promise<OrganizationQuestionsResponse> {
    const after = decodeCursor(query.cursor);
    if (after !== null && !UUID.test(after.id)) {
      throw invalidField('cursor', 'invalid_format', 'The cursor is not valid for this list.');
    }
    if ((await this.organizations.find(id, usagePeriod(now))) === null) {
      throw notFound('The organization does not exist.');
    }
    const rows = await this.activity.questions(id, after, query.limit + 1);
    const shown = rows.slice(0, query.limit);
    const answers = new Map(
      (await this.activity.nextTurns(shown.map((row) => row.id))).map((answer) => [
        answer.questionId,
        answer,
      ]),
    );
    return cursorPage(
      rows,
      query.limit,
      // A chat message is stamped from a JS date, so milliseconds are the whole instant.
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
      (row) => ({
        id: row.id,
        conversationId: row.conversationId,
        conversationTitle: row.conversationTitle ?? '',
        userId: row.userId,
        userName: row.userName,
        text: row.text,
        createdAt: row.createdAt.toISOString(),
        ...answerOf(answers, row.id),
      }),
    );
  }
}
