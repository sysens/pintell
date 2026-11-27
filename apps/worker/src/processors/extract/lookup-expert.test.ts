import { ProjectReader } from '@pintell/ai';
import type { JobPayload } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import { ScriptedClaude } from './__fixtures__/claude.js';
import {
  ANSWERS,
  EXPERT,
  hit,
  MemoryLookups,
  projectReply,
  ScriptedGateway,
} from './__fixtures__/lookup.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import { MemorySpendLedger } from './__fixtures__/memory-spend-ledger.js';
import { LookupExpertHandler } from './lookup-expert.handler.js';
import type { LookupSubject } from './lookup-store.js';
import type { PeopleDataResult } from './people-data.js';
import { SpendGuard } from './spend-cap.js';

const now = new Date('2026-11-27T09:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'lookup-expert' });
const payload: JobPayload<'lookup-expert'> = {
  expertId: 'expert-1',
  organizationId: 'org-1',
  userId: 'user-1',
  locale: 'en',
};

function setup(
  options: {
    answers?: Readonly<Record<string, PeopleDataResult>> | null;
    claude?: ScriptedClaude | null;
    subject?: LookupSubject | null;
    tokens?: number;
  } = {},
) {
  const store = new MemoryLookups(options.subject === undefined ? EXPERT : options.subject);
  const gateway = options.answers === null ? null : new ScriptedGateway(options.answers ?? ANSWERS);
  const quota = new MemoryQuota(options.tokens ?? 1_000_000);
  const clock = new FixedClock(now);
  const claude = options.claude === undefined ? new ScriptedClaude(projectReply()) : options.claude;
  const handler = new LookupExpertHandler(
    store,
    gateway,
    claude === null ? null : new ProjectReader(claude),
    quota,
    new SpendGuard(
      new MemorySpendLedger(),
      { dailyUsd: 5, monthlyUsd: 50 },
      'claude-opus-5',
      clock,
    ),
    clock,
  );
  return { handler, store, gateway, quota, claude };
}

describe('LookupExpertHandler', () => {
  it('keeps the present position, the project with its end, and both emails', async () => {
    const { handler, store, gateway, quota } = setup();
    const result = await handler.handle(payload, context);
    expect(store.saved).toHaveLength(1);
    expect(store.saved[0]).toMatchObject({
      organizationId: 'org-1',
      userId: 'user-1',
      positions: [{ title: 'Resident Engineer', employer: 'Consult JV', startDate: '2025-09' }],
      project: {
        name: 'Rehabilitation of the R34 road',
        funder: 'EBRD',
        endDate: '2027-12',
        // The page is on the employer's own domain: its standing is known, whatever the model said.
        endDateSource: {
          url: 'https://www.consult.example/r34',
          kind: 'consultant',
          published: '2026-06-26',
        },
        otherEndDate: null,
      },
      personalEmail: {
        address: 'test.expert@mail.example',
        status: 'verified',
        provider: 'provider-b',
        confirmedBy: null,
        atEmployer: null,
      },
      // What the gateway charged for the five calls.
      costMicro: 103_500,
      checkedAt: now,
    });
    expect([...(store.saved[0]?.callIds ?? [])].sort()).toEqual([
      'call-company',
      'call-personal',
      'call-profile',
      'call-search',
      'call-work',
    ]);
    expect(result).toMatchObject({ positions: 1, project: true, endDate: '2027-12' });
    // The reading is paid from the organization's budget, and the expert no longer shows as looked up.
    expect(quota.settled).toHaveLength(1);
    expect(store.finished).toEqual([null]);
    // Every call names whom it is for, and repeats safely within the job.
    expect(gateway?.calls.map((call) => [call.customer, call.idempotencyKey])).toEqual(
      expect.arrayContaining([
        ['org-1', `${context.jobId}:treg.people.email.find`],
        ['org-1', `${context.jobId}:treg.web.search`],
      ]),
    );
  });

  it('says of the work address that a second provider agrees and that it is the employer`s', async () => {
    const { handler, store, gateway } = setup();
    await handler.handle(payload, context);
    expect(store.saved[0]?.workEmail).toEqual({
      address: 't.expert@consult.example',
      status: 'verified',
      provider: 'provider-a',
      confirmedBy: 'provider-c',
      atEmployer: true,
    });
    const find = gateway?.calls.find((call) => call.tool === 'treg.people.email.find');
    expect(find?.body).toEqual({ linkedin_url: EXPERT.linkedinUrl, full_name: 'Test Expert' });
    expect(find?.headers).toMatchObject({ 'X-Treg-Route-Confirm': 'true' });
    // The employer is looked up by the company page the profile links, never by a name.
    expect(gateway?.calls.find((call) => call.tool === 'treg.companies.enrich')?.body).toEqual({
      linkedin_url: 'https://www.linkedin.com/company/consult-jv/',
    });
  });

  it('marks an address on another domain, and leaves the mark open where the employer is not known', async () => {
    const former = hit({ email: 't.expert@oldfirm.example' }, { verdict: 'valid' });
    const elsewhere = setup({ answers: { ...ANSWERS, 'treg.people.email.find': former } });
    await elsewhere.handler.handle(payload, context);
    expect(elsewhere.store.saved[0]?.workEmail).toMatchObject({
      atEmployer: false,
      confirmedBy: null,
    });

    const unlinked = hit({}, { raw: { jobTitle: 'Engineer', companyName: 'Consult JV' } });
    const unknown = setup({ answers: { ...ANSWERS, 'treg.linkedin.user.profile': unlinked } });
    await unknown.handler.handle(payload, context);
    expect(unknown.store.saved[0]?.workEmail).toMatchObject({ atEmployer: null });
    expect(unknown.gateway?.calls.map((call) => call.tool)).not.toContain('treg.companies.enrich');
  });

  it('keeps what was found when an address is missed, and no project without a model', async () => {
    const { handler, store, gateway, quota } = setup({
      answers: {
        ...ANSWERS,
        'treg.people.email.find.personal': hit({ email: null }, { costMicro: 0 }),
      },
      claude: null,
    });
    await handler.handle(payload, context);
    expect(store.saved[0]).toMatchObject({
      positions: [{ employer: 'Consult JV' }],
      project: null,
      workEmail: { status: 'verified' },
      personalEmail: null,
    });
    // No model: no search is paid for, and nothing is reserved.
    expect(gateway?.calls.map((call) => call.tool)).not.toContain('treg.web.search');
    expect(quota.settled).toEqual([]);
    expect(store.finished).toEqual([null]);
  });

  it('keeps the lookup without a project when the budget cannot hold the reading', async () => {
    const { handler, store, claude } = setup({ tokens: 10 });
    await handler.handle(payload, context);
    expect(store.saved[0]).toMatchObject({ project: null, workEmail: { status: 'verified' } });
    expect(claude?.requests).toEqual([]);
    expect(store.finished).toEqual([null]);
  });

  it('searches for no project where the profile describes no work', async () => {
    const bare = hit({}, { raw: { jobTitle: 'Engineer', companyName: 'Consult JV' } });
    const { handler, store, gateway, claude } = setup({
      answers: { ...ANSWERS, 'treg.linkedin.user.profile': bare },
    });
    await handler.handle(payload, context);
    expect(store.saved[0]).toMatchObject({
      positions: [{ title: 'Engineer', employer: 'Consult JV' }],
      project: null,
    });
    expect(gateway?.calls.map((call) => call.tool)).not.toContain('treg.web.search');
    expect(claude?.requests).toEqual([]);
  });

  it('shows a second end date another page states beside the first', async () => {
    const search = hit({
      results: [
        {
          title: 'Road agency',
          url: 'https://roads.example/r34',
          highlights: ['Completion of the works is planned for August 2028.'],
        },
        {
          title: 'News',
          url: 'https://news.example/r34',
          highlights: ['Completion is planned for 2027.'],
        },
      ],
    });
    const disputed = projectReply({
      end_date: '2028-08',
      quote: 'Completion of the works is planned for August 2028',
      source_kind: 'client',
      other_end_date: '2027',
      other_source: 2,
      other_quote: 'Completion is planned for 2027',
      other_source_kind: 'media',
    });
    const { handler, store } = setup({
      answers: { ...ANSWERS, 'treg.web.search': search },
      claude: new ScriptedClaude(disputed),
    });
    await handler.handle(payload, context);
    expect(store.saved[0]?.project).toMatchObject({
      endDate: '2028-08',
      endDateSource: { kind: 'client' },
      otherEndDate: { endDate: '2027', source: { url: 'https://news.example/r34', kind: 'media' } },
    });
  });

  it('fails as unavailable when the gateway answers nothing, and saves nothing', async () => {
    const { handler, store } = setup({ answers: {} });
    expect(await handler.handle(payload, context)).toEqual({
      status: 'failed',
      code: 'service_unavailable',
    });
    expect(store.saved).toEqual([]);
    expect(store.finished).toEqual(['service_unavailable']);
  });

  it('fails as disabled without a gateway, and skips an expert it cannot look up by anything', async () => {
    const disabled = setup({ answers: null });
    expect(await disabled.handler.handle(payload, context)).toEqual({
      status: 'failed',
      code: 'feature_disabled',
    });
    expect(disabled.store.finished).toEqual(['feature_disabled']);

    const unlinked = setup({ subject: { ...EXPERT, linkedinUrl: null } });
    expect(await unlinked.handler.handle(payload, context)).toEqual({
      skipped: 'no profile address',
    });
    const gone = setup({ subject: null });
    expect(await gone.handler.handle(payload, context)).toEqual({ skipped: 'missing' });
    expect([...unlinked.store.finished, ...gone.store.finished]).toEqual([null, null]);
    expect(unlinked.gateway?.calls).toEqual([]);
  });
});
