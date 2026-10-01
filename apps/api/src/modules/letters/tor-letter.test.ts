import { torLetterStreamEventSchema, type TorLetterStreamEvent } from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { STUB_DATABASE } from '../member/testing/stubs.js';
import { loadModelConfig } from '../models/model-config.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { message, QuotaLedger, ScriptedClaude } from '../models/testing/claude-fakes.js';
import { letterInput, letterRecipient, letterSubject } from './tor-letter-input.js';
import { type LetterNoticeFacts, TorLetterRepository } from './tor-letter.repository.js';
import { TorLetterService } from './tor-letter.service.js';

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'member',
};

const NOTICE: LetterNoticeFacts = {
  title: 'Consulting services for irrigation design',
  projectName: 'Irrigation Modernisation',
  bidReference: 'UZ-IRR-CS-01',
  country: 'Uzbekistan',
  contactName: 'Mr. A. Karimov',
  contactOrganization: 'Ministry of Water Resources',
  contactEmail: 'piu@water.uz',
  contactAddress: '1 Navoi Street',
  contactCity: 'Tashkent',
  contactCountry: null,
  deadlineAt: new Date('2026-10-15T12:00:00Z'),
};

class FakeLetters extends TorLetterRepository {
  notices = new Map<string, LetterNoticeFacts>([['OP00001', NOTICE]]);

  constructor() {
    super(STUB_DATABASE);
  }

  override notice(noticeId: string): Promise<LetterNoticeFacts | null> {
    return Promise.resolve(this.notices.get(noticeId) ?? null);
  }

  override organizationName(): Promise<string | null> {
    return Promise.resolve('Acme Consulting LLC');
  }
}

async function collect(
  events: AsyncIterable<TorLetterStreamEvent>,
): Promise<TorLetterStreamEvent[]> {
  const seen: TorLetterStreamEvent[] = [];
  for await (const event of events) {
    seen.push(torLetterStreamEventSchema.parse(event));
  }
  return seen;
}

describe('ToR request letter', () => {
  let ledger: QuotaLedger;

  function service(claude: ScriptedClaude | null): TorLetterService {
    return new TorLetterService(
      new FakeLetters(),
      new ModelRuntime(loadModelConfig({}), claude, null),
      ledger,
      silentLog,
    );
  }

  beforeEach(() => {
    ledger = new QuotaLedger();
  });

  it('builds the facts from the notice and the organization name only', () => {
    const input = letterInput(
      NOTICE,
      'Acme Consulting LLC',
      { locale: 'ru' },
      new Date('2026-09-24T08:00:00Z'),
    );
    expect(input.notice).toMatchObject({
      title: NOTICE.title,
      reference: 'UZ-IRR-CS-01',
      procuringEntity: 'Ministry of Water Resources',
      contactAddress: '1 Navoi Street, Tashkent',
      deadline: '2026-10-15 12:00 UTC',
    });
    expect(input.sender).toEqual({ companyName: 'Acme Consulting LLC' });
    expect(input.date).toBe('2026-09-24');
    expect(letterSubject(input)).toBe(
      `Запрос технического задания: ${NOTICE.title} (UZ-IRR-CS-01)`,
    );
    const renamed = letterInput(
      NOTICE,
      'Acme',
      { locale: 'en', recipientName: 'Ms. B. Aliyeva' },
      new Date(),
    );
    expect(letterRecipient(renamed)).toEqual({
      name: 'Ms. B. Aliyeva',
      organization: 'Ministry of Water Resources',
      email: 'piu@water.uz',
    });
  });

  it('streams drafts, then the letter, and settles the reported usage', async () => {
    const claude = new ScriptedClaude([
      message('Dear Mr. Karimov,\n\nWe request the ToR.', { input: 700, output: 90 }),
    ]);
    const letters = service(claude);
    const prepared = await letters.prepare(principal, 'org_1', 'OP00001', { locale: 'en' });
    const events = await collect(letters.stream(prepared, new AbortController().signal));
    expect(events.slice(0, -1).every((event) => event.event === 'draft')).toBe(true);
    const letter = events.at(-1);
    expect(letter?.event).toBe('letter');
    expect(letter?.event === 'letter' && letter.data.body).toBe(
      'Dear Mr. Karimov,\n\nWe request the ToR.',
    );
    expect(ledger.reserved[0]).toBeGreaterThan(4000);
    expect(ledger.settled).toEqual([{ inputTokens: 700, outputTokens: 90 }]);
    expect(ledger.released).toBe(0);
  });

  it('reports a failed draft in-band and settles what the model billed', async () => {
    const claude = new ScriptedClaude([
      message('', { stopReason: 'refusal', input: 500, output: 0 }),
    ]);
    const letters = service(claude);
    const prepared = await letters.prepare(principal, 'org_1', 'OP00001', { locale: 'uz' });
    const events = await collect(letters.stream(prepared, new AbortController().signal));
    expect(events).toEqual([{ event: 'error', data: { code: 'internal_error', message: null } }]);
    expect(ledger.settled).toEqual([{ inputTokens: 500, outputTokens: 0 }]);
  });

  it('refuses before any reservation: unknown notice, no model, exhausted quota', async () => {
    const claude = new ScriptedClaude([]);
    await expect(
      service(claude).prepare(principal, 'org_1', 'OP404', { locale: 'en' }),
    ).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(
      service(null).prepare(principal, 'org_1', 'OP00001', { locale: 'en' }),
    ).rejects.toMatchObject({
      code: 'feature_disabled',
      status: 503,
    });
    ledger.refuse = new AppError('quota_exhausted', 429);
    await expect(
      service(claude).prepare(principal, 'org_1', 'OP00001', { locale: 'en' }),
    ).rejects.toMatchObject({
      code: 'quota_exhausted',
    });
    expect(ledger.reserved).toEqual([]);
    expect(claude.requests).toHaveLength(0);
  });
});
