import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { NOTICE_BODY } from './__fixtures__/claude.js';
import { GoldsetFormatError, parseGoldset } from './goldset.js';
import {
  GROUNDING_NOTE,
  groundNotice,
  runGroundingReport,
  summariseGrounding,
} from './grounding-report.js';

const GOLDSET = resolve(import.meta.dirname, '../../../../../evaluation/goldset');

const RULE = '='.repeat(70);
const SAMPLE = [
  '# OP00000042 — Uzbekistan — Invitation for Bids',
  '',
  "## E'LON MATNI",
  '',
  NOTICE_BODY,
  '',
  RULE,
  '## YUKLANGAN HUJJAT (tor, 120 belgi)',
  'manba: https://example.test/tor',
  '',
  '# Tasks',
  'The Consultant shall supervise the works.',
].join('\r\n');

let scratch: string | null = null;

afterEach(async () => {
  if (scratch !== null) {
    await rm(scratch, { recursive: true, force: true });
    scratch = null;
  }
});

describe('parseGoldset', () => {
  it('splits the body and document sections on the rule and header together', () => {
    const notice = parseGoldset('OP00000042_Uzbekistan.txt', SAMPLE);
    expect(notice).toMatchObject({
      id: 'OP00000042',
      country: 'Uzbekistan',
      noticeType: 'Invitation for Bids',
      body: NOTICE_BODY,
    });
    expect(notice.documents).toEqual([
      {
        kind: 'tor',
        url: 'https://example.test/tor',
        text: '# Tasks\nThe Consultant shall supervise the works.',
      },
    ]);
  });

  it('refuses a file without the body section', () => {
    expect(() => parseGoldset('OP1_X.txt', '# OP1 — X — Y\n\nno body')).toThrow(GoldsetFormatError);
  });

  it('reads every carried-over gold set file', async () => {
    const files = (await readdir(GOLDSET)).filter((name) => name.endsWith('.txt'));
    expect(files).toHaveLength(15);
    for (const file of files) {
      const notice = parseGoldset(file, await readFile(join(GOLDSET, file), 'utf8'));
      expect(notice.id).toMatch(/^OP\d+$/);
      expect(notice.body.length).toBeGreaterThan(0);
    }
  });
});

describe('grounding report', () => {
  it('measures L1 quotes against the body and documents', async () => {
    const notice = parseGoldset('OP00000042_Uzbekistan.txt', SAMPLE);
    await expect(groundNotice(notice, { layers: ['L1'], extractor: null })).resolves.toEqual({
      id: 'OP00000042',
      requirements: 2,
      quotes: 2,
      grounded: 2,
      rate: 1,
      error: null,
    });
  });

  it('reports grounding only, counting notices that yielded nothing', () => {
    const report = summariseGrounding(
      [
        { id: 'A', requirements: 2, quotes: 4, grounded: 3, rate: 0.75, error: null },
        { id: 'B', requirements: 0, quotes: 0, grounded: 0, rate: null, error: null },
      ],
      { model: null, layers: ['L1'] },
    );
    expect(report).toMatchObject({
      measured: 'grounding',
      note: GROUNDING_NOTE,
      layers: 'L1',
      total: { quotes: 4, grounded: 3, rate: 0.75, emptyNotices: 1 },
    });
    expect(report.note).toMatch(/precision and recall are not measured/);
  });

  it('writes JSON and fails below the threshold given as an argument', async () => {
    scratch = await mkdtemp(join(tmpdir(), 'goldset-'));
    await writeFile(join(scratch, 'OP00000042_Uzbekistan.txt'), SAMPLE, 'utf8');
    await writeFile(
      join(scratch, 'OP00000043_Moldova.txt'),
      "# OP00000043 — Moldova — Invitation for Bids\n\n## E'LON MATNI\n\nNo criteria here.\n",
      'utf8',
    );
    const output: string[] = [];
    const env = { GOLDSET_DIR: scratch };
    const passed = await runGroundingReport(['0.9'], env, (text) => output.push(text));
    expect(passed).toBe(0);
    const report = z
      .object({ note: z.string(), total: z.record(z.string(), z.number()) })
      .parse(JSON.parse(output.join('')));
    expect(report.note).toBe(GROUNDING_NOTE);
    expect(report.total).toEqual({ quotes: 2, grounded: 2, rate: 1, emptyNotices: 1 });
    await expect(runGroundingReport(['1.5'], env, () => undefined)).rejects.toThrow();
  });
});
