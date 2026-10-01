import { readFileSync } from 'node:fs';

import { type JsonObject, jsonObjectSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { contentHash } from '../shared/hash.js';
import { mapWorldBankNotice } from './notice-mapper.js';

const page = z
  .object({ procnotices: z.array(jsonObjectSchema) })
  .parse(
    JSON.parse(
      readFileSync(new URL('./__fixtures__/procnotices-page.json', import.meta.url), 'utf8'),
    ),
  );
const [FULL = {}, MINIMAL = {}] = page.procnotices;
const OPTIONS = {
  noticeDetailUrlTemplate:
    'https://projects.worldbank.org/en/projects-operations/procurement-detail/{id}',
};

function mapped(record: JsonObject) {
  const outcome = mapWorldBankNotice(record, OPTIONS);
  if (!outcome.ok) {
    throw new Error(`unexpectedly rejected: ${outcome.issue.reason}`);
  }
  return outcome.notice;
}

describe('mapWorldBankNotice', () => {
  it('maps a full payload', () => {
    const notice = mapped(FULL);
    expect(notice).toMatchObject({
      id: 'OP00458234',
      source: 'worldbank',
      noticeType: 'Request for Expression of Interest',
      noticeDate: '2026-07-22',
      submissionDate: '2026-07-22T00:00:00.000Z',
      deadlineDate: '2026-08-12',
      deadlineTimeRaw: '17:00',
      deadlineTimeZoneHint: null,
      country: 'Western and Central Africa',
      countries: ['Western and Central Africa'],
      projectId: 'P176932',
      procurementMethodCode: 'LCS',
      title: 'Recruitment of Graphic Design Consultant',
      sourceUrl:
        'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00458234',
      listingHash: null,
    });
    expect(notice.contact.email).toBe('buyer@example.org');
  });

  it('keeps the body raw: sanitising is the worker’s job, before storage', () => {
    const notice = mapped(FULL);
    expect(notice.bodyHtml).toBe('<p>Body</p><script>alert(1)</script>');
    expect(notice.bodyText).toBeNull();
  });

  it('hashes the payload exactly as received, so an unchanged record is skipped', () => {
    const notice = mapped(FULL);
    expect(notice.contentHash).toBe(contentHash(FULL));
    expect(notice.rawPayload).toEqual(FULL);
  });

  it('turns missing optional blocks into blanks, never errors', () => {
    const notice = mapped(MINIMAL);
    expect(notice.id).toBe('OP00459233');
    expect(notice.contact.email).toBe('');
    expect(notice.deadlineDate).toBeNull();
    // No description: the headline falls back to what the notice does say.
    expect(notice.title).toBe('Contract Award');
  });

  it('rejects a payload without an id, with the reason', () => {
    expect(mapWorldBankNotice({ notice_type: 'Contract Award' }, OPTIONS)).toEqual({
      ok: false,
      issue: { ref: 'record without id', reason: 'no id' },
    });
  });

  it('rejects a record whose fields are not even scalars', () => {
    const outcome = mapWorldBankNotice({ id: 'OP1', project_name: { nested: true } }, OPTIONS);
    expect(outcome.ok).toBe(false);
    expect(!outcome.ok && outcome.issue).toEqual({
      ref: 'OP1',
      reason: 'unexpected shape at project_name',
    });
  });

  it('truncates long values to the column width', () => {
    const notice = mapped({ ...MINIMAL, procurement_method_code: 'X'.repeat(90) });
    expect(notice.procurementMethodCode).toHaveLength(32);
  });

  it('joins list values the way the legacy client did', () => {
    const notice = mapped({ ...MINIMAL, bid_reference_no: ['RW', 'SAA', 473606] });
    expect(notice.bidReference).toBe('RW SAA 473606');
  });
});
