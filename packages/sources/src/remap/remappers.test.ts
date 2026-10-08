import { readFileSync } from 'node:fs';

import { jsonObjectSchema, jsonValueSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { parseAttachments } from '../adb/attachments-parser.js';
import { DEFAULT_ADB_CONFIG } from '../adb/config.js';
import { parseCsrnDetail } from '../adb/detail-parser.js';
import { parseListingRows } from '../adb/listing-parser.js';
import { mapCsrn } from '../adb/mapper.js';
import { parseHtml } from '../html/dom.js';
import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import { STORED_NOTICE_REMAPPERS } from './remappers.js';

const adbFixture = (name: string) =>
  parseHtml(readFileSync(new URL(`../adb/__fixtures__/${name}`, import.meta.url), 'utf8'));
const worldBankFixture = (name: string) =>
  jsonValueSchema.parse(
    JSON.parse(readFileSync(new URL(`../worldbank/__fixtures__/${name}`, import.meta.url), 'utf8')),
  );

describe('STORED_NOTICE_REMAPPERS', () => {
  it('maps a stored CSRN again to what the walk mapped', () => {
    const [row] = parseListingRows(adbFixture('listing.html')).rows;
    const profile = parseCsrnDetail(adbFixture('detail.html'));
    if (row === undefined || profile === null) {
      throw new Error('fixtures missing');
    }
    const record = {
      profile,
      tor: null,
      cost: null,
      dataSheet: null,
      evaluation: null,
      attachments: parseAttachments(adbFixture('detail.html')).map((link) => link.attachment),
    };
    const walked = mapCsrn(row, record, {
      countries: PLAIN_COUNTRY_CONTEXT,
      place: null,
      sectors: ['Education'],
      listingUrl: DEFAULT_ADB_CONFIG.listingUrl,
      portalUrl: DEFAULT_ADB_CONFIG.homeUrl,
      tendersUrl: DEFAULT_ADB_CONFIG.tendersUrl,
    });
    const raw = jsonObjectSchema.parse(walked?.rawPayload);
    const remapped = STORED_NOTICE_REMAPPERS.adb?.(raw);
    expect(remapped?.opportunity).toEqual(walked?.opportunity);
    expect(remapped?.description).toBe(walked?.description);
    expect(STORED_NOTICE_REMAPPERS.adb?.({ listing: {} })).toBeNull();
  });

  it('maps a World Bank procurement record and a pipeline project each its own way', () => {
    const notices = z
      .object({ procnotices: z.array(jsonObjectSchema) })
      .parse(worldBankFixture('procnotices-page.json')).procnotices;
    const pipeline = Object.values(
      z
        .object({ projects: z.record(z.string(), jsonObjectSchema) })
        .parse(worldBankFixture('pipeline-v3.json')).projects,
    );
    const [notice] = notices;
    const [project] = pipeline;
    expect(notice === undefined ? null : STORED_NOTICE_REMAPPERS.worldbank?.(notice)?.source).toBe(
      'worldbank',
    );
    expect(
      project === undefined ? null : STORED_NOTICE_REMAPPERS.worldbank?.(project)?.opportunity.kind,
    ).toBe('potential');
    expect(STORED_NOTICE_REMAPPERS.ebrd).toBeNull();
  });
});
