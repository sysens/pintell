import { type ProjectReader, totalInputTokens } from '@pintell/ai';
import type {
  ErrorCode,
  ExpertLookupPosition,
  ExpertLookupProject,
  JsonObject,
} from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { projectCall } from './call-estimate.js';
import { currentPositions, foundEmail, positionsText, projectQuery } from './lookup-profile.js';
import { companyDomain, employerProfileUrl, onDomain, searchResults } from './lookup-sources.js';
import { ExpertLookupStore } from './lookup-store.js';
import type { PeopleData, PeopleDataCall, PeopleDataResult } from './people-data.js';
import { SpendGuard } from './spend-cap.js';
import { UploadQuota } from './upload-quota.js';

/** `PeopleData | null`: null without a gateway token. */
export const PEOPLE_DATA = Symbol('PeopleData');
/** `ProjectReader | null`: null without a model key. */
export const PROJECT_READER = Symbol('ProjectReader');

type Tool = Pick<PeopleDataCall, 'tool' | 'maxCostUsd' | 'headers'>;

/**
 * The gateway's routed tools a lookup calls, each with the most it may cost.
 * A routed tool tries its providers cheapest first and stops at the first
 * that answers, so the ceiling is what a hard case costs, not a usual one
 * (a usual lookup is about ten cents, most of it the personal email).
 *
 * The profile is asked of the providers that return the positions with their
 * descriptions; the ones left out return a head only, or miss most profiles.
 */
const PROFILE: Tool = {
  tool: 'treg.linkedin.user.profile',
  maxCostUsd: 0.05,
  headers: {
    'X-Treg-Route-Prefer': 'fetchinio,harvestapi,anyapi',
    'X-Treg-Route-Exclude': 'brightdata,scrapecreators,justoneapi',
  },
};
/**
 * Each address is checked for deliverability in the same call, at that check's own price.
 * The work address is also asked of a second provider: one that returns the same address
 * on its own makes it the likelier to be the person's and current.
 */
const WORK_EMAIL: Tool = {
  tool: 'treg.people.email.find',
  maxCostUsd: 0.25,
  headers: { 'X-Treg-Route-Verify': 'true', 'X-Treg-Route-Confirm': 'true' },
};
const PERSONAL_EMAIL: Tool = {
  tool: 'treg.people.email.find.personal',
  maxCostUsd: 0.3,
  headers: { 'X-Treg-Route-Verify': 'true' },
};
const WEB_SEARCH: Tool = { tool: 'treg.web.search', maxCostUsd: 0.03 };
/** The present employer's own domain: what a work address and a source are held against. */
const COMPANY: Tool = { tool: 'treg.companies.enrich', maxCostUsd: 0.03 };
const SEARCH_RESULTS = 8;

/**
 * The lookup of one directory expert's present work and contacts, asked for
 * by a member: the public profile for the positions held now, a work and a
 * personal email, and — where the profile describes the present work — a web
 * search read by a model for the project and when it ends (`ProjectReader`;
 * an end date is kept only with the page that states it).
 *
 * The gateway's calls are paid by the deployment and repeat-safe: a retried
 * job sends the same keys and is answered from the first attempt. The reading
 * is charged to the asking organization's token budget and held against the
 * extraction spend ceiling; without a budget or a model the lookup is kept
 * without a project. However it ends, the expert stops showing as being
 * looked up.
 */
@Injectable()
export class LookupExpertHandler {
  constructor(
    private readonly store: ExpertLookupStore,
    @Inject(PEOPLE_DATA) private readonly people: PeopleData | null,
    @Inject(PROJECT_READER) private readonly reader: ProjectReader | null,
    private readonly quota: UploadQuota,
    private readonly spend: SpendGuard,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'lookup-expert'>, context: JobContext): Promise<JobResult> {
    const { expertId } = payload;
    const fail = async (code: ErrorCode): Promise<JobResult> => {
      await this.store.finish(expertId, code);
      return { status: 'failed', code };
    };
    const expert = await this.store.expert(expertId);
    if (expert?.linkedinUrl === null || expert === null) {
      await this.store.finish(expertId, null);
      return { skipped: expert === null ? 'missing' : 'no profile address' };
    }
    if (this.people === null) {
      return fail('feature_disabled');
    }
    const people = this.people;
    const answers: PeopleDataResult[] = [];
    const ask = async (tool: Tool, body: JsonObject): Promise<PeopleDataResult> => {
      const answer = await people.call({
        ...tool,
        body,
        customer: payload.organizationId,
        idempotencyKey: `${context.jobId}:${tool.tool}`,
        signal: context.signal,
      });
      answers.push(answer);
      return answer;
    };
    const identity = { linkedin_url: expert.linkedinUrl };
    try {
      const [profile, work, personal] = await Promise.all([
        ask(PROFILE, identity),
        ask(WORK_EMAIL, { ...identity, full_name: expert.fullName }),
        ask(PERSONAL_EMAIL, identity),
      ]);
      context.signal.throwIfAborted();
      if (!profile.ok && !work.ok && !personal.ok) {
        // The gateway refused all three (no balance, no network): nothing was learnt.
        context.log.warn(
          { expertId, codes: [profile.code, work.code, personal.code] },
          'people-data gateway answered nothing',
        );
        return await fail('service_unavailable');
      }
      const positions = profile.ok ? currentPositions(profile.raw) : [];
      const employer = profile.ok ? employerProfileUrl(profile.raw) : null;
      const domain =
        employer === null ? null : companyDomain(await ask(COMPANY, { linkedin_url: employer }));
      const project = await this.project(positions, domain, payload, context, ask);
      const address = foundEmail(work);
      const workEmail =
        address === null || domain === null
          ? address
          : { ...address, atEmployer: onDomain(address.address, domain) };
      await this.store.save(expertId, {
        organizationId: payload.organizationId,
        userId: payload.userId,
        positions,
        project: project.found,
        workEmail,
        personalEmail: foundEmail(personal),
        costMicro: answers.reduce((sum, answer) => sum + answer.costMicro, 0),
        callIds: answers.flatMap((answer) => answer.callId ?? []),
        checkedAt: this.clock.now(),
      });
      await this.store.finish(expertId, null);
      return {
        positions: positions.length,
        project: project.found !== null,
        endDate: project.found?.endDate ?? null,
        workEmail: workEmail?.status ?? null,
        personalEmail: foundEmail(personal)?.status ?? null,
        costMicro: answers.reduce((sum, answer) => sum + answer.costMicro, 0),
        inputTokens: project.inputTokens,
        outputTokens: project.outputTokens,
      };
    } catch (error) {
      // A retry starts from a lookup that shows as failed, never as still running.
      await this.store.finish(expertId, 'service_unavailable');
      throw error;
    }
  }

  /**
   * The project of the present work and its end, read from a web search. None
   * where the profile describes no work, no model is configured, the spend
   * ceiling is reached or the organization's budget cannot hold the reading:
   * the lookup is worth keeping without it.
   */
  private async project(
    positions: readonly ExpertLookupPosition[],
    employerDomain: string | null,
    payload: JobPayload<'lookup-expert'>,
    context: JobContext,
    ask: (tool: Tool, body: JsonObject) => Promise<PeopleDataResult>,
  ): Promise<{ found: ExpertLookupProject | null; inputTokens: number; outputTokens: number }> {
    const none = { found: null, inputTokens: 0, outputTokens: 0 };
    const query = projectQuery(positions);
    if (this.reader === null || query === null) {
      return none;
    }
    if ((await this.spend.reached(['L3'], this.clock.now())) !== null) {
      return none;
    }
    const results = searchResults(
      await ask(WEB_SEARCH, { q: query, limit: SEARCH_RESULTS, contents: true }),
      employerDomain,
    );
    const text = positionsText(positions);
    const call = projectCall(text.length + results.reduce((sum, row) => sum + row.text.length, 0));
    const reservation = await this.quota.reserve(
      payload.organizationId,
      call.inputTokens + call.maxOutputTokens,
      this.clock.now(),
    );
    if (reservation === null) {
      return none;
    }
    const hold = this.spend.open('extraction');
    let inputTokens = 0;
    let outputTokens = 0;
    try {
      if ((await hold.cover([call])) !== null) {
        return none;
      }
      const read = await this.reader.read(
        {
          positions: text,
          results,
          language: payload.locale,
          today: this.clock.now().toISOString().slice(0, 10),
        },
        { signal: context.signal },
      );
      if (read.meta !== null) {
        inputTokens = totalInputTokens(read.meta.usage);
        outputTokens = read.meta.usage.outputTokens;
      }
      if (!read.ok) {
        this.spend.noteFailure(`${read.reason}: ${read.message}`, this.clock.now());
        return { found: null, inputTokens, outputTokens };
      }
      return { found: read.value, inputTokens, outputTokens };
    } finally {
      if (inputTokens + outputTokens > 0) {
        await this.quota.settle(reservation, inputTokens, outputTokens);
      } else {
        await this.quota.release(reservation);
      }
      await this.spend.release(hold);
    }
  }
}
