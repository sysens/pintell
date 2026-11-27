import type { ErrorCode, JsonObject } from '@pintell/contracts';

import { ExpertLookupStore, type LookupFound, type LookupSubject } from '../lookup-store.js';
import { PeopleData, type PeopleDataCall, type PeopleDataResult } from '../people-data.js';
import { answer } from './claude.js';

export const EXPERT: LookupSubject = {
  id: 'expert-1',
  fullName: 'Test Expert',
  linkedinUrl: 'https://www.linkedin.com/in/test-expert',
};

/** The lookups a handler leaves, in place of the table and the run note. */
export class MemoryLookups extends ExpertLookupStore {
  readonly saved: LookupFound[] = [];
  /** How each lookup ended: null, or why nothing was found out. */
  readonly finished: (ErrorCode | null)[] = [];
  constructor(private readonly subject: LookupSubject | null) {
    super();
  }
  expert(): Promise<LookupSubject | null> {
    return Promise.resolve(this.subject);
  }
  save(_expertId: string, found: LookupFound): Promise<void> {
    this.saved.push(found);
    return Promise.resolve();
  }
  finish(_expertId: string, failure: ErrorCode | null): Promise<void> {
    this.finished.push(failure);
    return Promise.resolve();
  }
}

/** An answer of the gateway. */
export const hit = (
  output: JsonObject,
  more: Partial<Extract<PeopleDataResult, { ok: true }>> = {},
): PeopleDataResult => ({
  ok: true,
  output,
  raw: null,
  provider: 'provider-a',
  verdict: null,
  confirmedBy: null,
  costMicro: 1000,
  callId: `call-${Object.keys(output).join('-') || 'empty'}`,
  ...more,
});

export const refused: PeopleDataResult = {
  ok: false,
  status: 402,
  code: 'insufficient_balance',
  costMicro: 0,
  callId: null,
};

/** The gateway, answering each tool as a test scripts it; an unscripted tool is refused. */
export class ScriptedGateway extends PeopleData {
  readonly calls: PeopleDataCall[] = [];
  constructor(private readonly answers: Readonly<Record<string, PeopleDataResult>>) {
    super();
  }
  call(call: PeopleDataCall): Promise<PeopleDataResult> {
    this.calls.push(call);
    return Promise.resolve(this.answers[call.tool] ?? refused);
  }
}

/** A lookup where everything is found: position, employer, both addresses, a dated project. */
export const ANSWERS: Readonly<Record<string, PeopleDataResult>> = {
  'treg.linkedin.user.profile': hit(
    { full_name: 'Test Expert' },
    {
      raw: {
        companyLinkedinUrl: 'https://www.linkedin.com/company/consult-jv/',
        experiences: [
          {
            name: 'Consult JV',
            jobTitle: 'Resident Engineer',
            description: 'Project: Rehabilitation of the R34 road, Moldova, financed by EBRD.',
            current: true,
            timePeriod: { startDate: { year: 2025, month: 9 }, endDate: null },
          },
        ],
      },
      costMicro: 1500,
      callId: 'call-profile',
    },
  ),
  'treg.companies.enrich': hit(
    { name: 'Consult JV', domain: 'consult.example' },
    { costMicro: 1000, callId: 'call-company' },
  ),
  'treg.people.email.find': hit(
    { email: 't.expert@consult.example' },
    { verdict: 'valid', confirmedBy: 'provider-c', costMicro: 10_000, callId: 'call-work' },
  ),
  'treg.people.email.find.personal': hit(
    { email: 'test.expert@mail.example' },
    { verdict: 'valid', provider: 'provider-b', costMicro: 84_000, callId: 'call-personal' },
  ),
  'treg.web.search': hit(
    {
      results: [
        {
          title: 'Supervision of R34',
          url: 'https://www.consult.example/r34',
          highlights: ['Works are to be completed by December 2027.'],
          publishedDate: '2026-06-26T00:00:00.000Z',
        },
      ],
    },
    { costMicro: 7000, callId: 'call-search' },
  ),
};

/** The model's reading of `ANSWERS`: the project, dated from the one result. */
export const projectReply = (overrides: JsonObject = {}) => ({
  ...answer(),
  content: [
    {
      type: 'text' as const,
      text: JSON.stringify({
        project_named: true,
        name: 'Rehabilitation of the R34 road',
        name_quote: 'Rehabilitation of the R34 road, Moldova, financed by EBRD',
        country: 'Moldova',
        funder: 'EBRD',
        summary: 'Road rehabilitation, supervised for the Engineer.',
        end_date: '2027-12',
        source: 1,
        quote: 'Works are to be completed by December 2027',
        source_kind: 'media',
        other_end_date: '',
        other_source: 0,
        other_quote: '',
        other_source_kind: 'other',
        ...overrides,
      }),
      citations: null,
    },
  ],
});
