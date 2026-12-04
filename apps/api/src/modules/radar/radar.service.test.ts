import { NotFoundException } from '@nestjs/common';
import {
  type RadarNoticeLevels,
  type RadarResult,
  tenderRadarResponseSchema,
} from '@pintell/contracts';
import { RADAR_RULES_VERSION } from '@pintell/domain/radar';
import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../member/testing/stubs.js';
import {
  RadarRepository,
  type StoredNoticeRadar,
  type StoredProjectRadar,
} from './radar.repository.js';
import { RadarService } from './radar.service.js';

function result(code: RadarResult['code'], scope: RadarResult['scope']): RadarResult {
  return {
    code,
    scope,
    basis: 'rule',
    outcome: 'clear',
    severity: null,
    reason: null,
    checked: {},
    findings: [],
  };
}

const SOURCES = {
  noticesCompared: 25,
  awardsCompared: 9,
  sanctionsFetchedAt: '2026-11-30T22:30:57.000Z',
  isrDate: '2026-06-23',
  isrSequence: 5,
  panelFetchedAt: null,
};

const LEVELS: RadarNoticeLevels = {
  checked: 12,
  counts: { high: 1, medium: 2, low: 3, info: 0 },
  high: [{ id: 'OP00463901', title: 'Consulting services for the PIU' }],
};

class FakeRadar extends RadarRepository {
  constructor(
    private readonly stored: StoredNoticeRadar | null,
    private readonly projectRow: StoredProjectRadar | null = null,
    private readonly source: string | null = 'worldbank',
  ) {
    super(STUB_DATABASE);
  }

  override projectSource(): Promise<string | null> {
    return Promise.resolve(this.source);
  }

  override notice(): Promise<StoredNoticeRadar | null> {
    return Promise.resolve(this.stored);
  }

  override project(): Promise<StoredProjectRadar | null> {
    return Promise.resolve(this.projectRow);
  }

  override noticeLevels(): Promise<RadarNoticeLevels> {
    return Promise.resolve(LEVELS);
  }
}

const computed = new Date('2026-11-30T23:01:29Z');
const worldBank: StoredNoticeRadar = {
  source: 'worldbank',
  projectId: 'P178286',
  results: [result('submission_period', 'notice')],
  rulesVersion: RADAR_RULES_VERSION,
  computedAt: computed,
};
const project: StoredProjectRadar = {
  results: [result('isr_rating', 'project')],
  sources: SOURCES,
  rulesVersion: RADAR_RULES_VERSION,
  computedAt: computed,
};

describe('RadarService', () => {
  it('answers 404 for a notice it does not hold', async () => {
    await expect(new RadarService(new FakeRadar(null)).forNotice('OP1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('covers World Bank notices only', async () => {
    const adb = { ...worldBank, source: 'adb' };
    expect(await new RadarService(new FakeRadar(adb)).forNotice('OP1')).toEqual({
      state: 'unsupported',
    });
  });

  it('says pending, never stale, before a run or after the rules changed', async () => {
    const none = { ...worldBank, results: null, computedAt: null, rulesVersion: null };
    expect(await new RadarService(new FakeRadar(none)).forNotice('OP1')).toEqual({
      state: 'pending',
    });
    const older = { ...worldBank, rulesVersion: RADAR_RULES_VERSION - 1 };
    expect(await new RadarService(new FakeRadar(older)).forNotice('OP1')).toEqual({
      state: 'pending',
    });
  });

  it('follows the notice`s own results with its project`s, and serves what the contract allows', async () => {
    const response = await new RadarService(new FakeRadar(worldBank, project)).forNotice(
      'OP00463901',
    );
    expect(tenderRadarResponseSchema.parse(response)).toEqual(response);
    expect(response).toMatchObject({
      state: 'ready',
      computedAt: '2026-11-30T23:01:29.000Z',
      projectId: 'P178286',
      sources: SOURCES,
    });
    expect(response.state === 'ready' && response.results.map((item) => item.code)).toEqual([
      'submission_period',
      'isr_rating',
    ]);
  });

  it('adds the Bank rule beside a rule-based check, and none beside one that compares facts', async () => {
    const response = await new RadarService(new FakeRadar(worldBank, project)).forNotice('OP1');
    const [period, rating] = response.state === 'ready' ? response.results : [];
    expect(period?.rule).toMatchObject({
      paragraph: 'Annex XII, para 7.1 e.',
      highlights: ['normally no less than 10 Business Days'],
      edition: 7,
    });
    expect(period?.rule?.url).toContain('Procurement-Regulations');
    expect(period?.rule?.quote).toContain(period?.rule?.highlights[0]);
    expect(rating?.rule).toBeUndefined();
  });

  it('leaves out a project radar computed under older rules, and says it is pending', async () => {
    const stale = { ...project, rulesVersion: RADAR_RULES_VERSION - 1 };
    const response = await new RadarService(new FakeRadar(worldBank, stale)).forNotice(
      'OP00463901',
    );
    expect(response.state === 'ready' && response.results.map((item) => item.code)).toEqual([
      'submission_period',
    ]);
    expect(response).toMatchObject({
      sources: { noticesCompared: 0, isrDate: null },
      projectPending: true,
    });
    const current = await new RadarService(new FakeRadar(worldBank, project)).forNotice('OP1');
    expect(current).toMatchObject({ projectPending: false });
  });

  it('serves a project`s own radar: 404 unknown, unsupported for another bank, pending before a run', async () => {
    await expect(
      new RadarService(new FakeRadar(null, null, null)).forProject('P1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await new RadarService(new FakeRadar(null, project, 'adb')).forProject('P1')).toEqual({
      state: 'unsupported',
    });
    expect(await new RadarService(new FakeRadar(null, null)).forProject('P1')).toEqual({
      state: 'pending',
    });
    const response = await new RadarService(new FakeRadar(null, project)).forProject('P178286');
    expect(tenderRadarResponseSchema.parse(response)).toEqual(response);
    expect(response).toMatchObject({
      state: 'ready',
      projectId: 'P178286',
      sources: SOURCES,
      noticeLevels: LEVELS,
    });
  });
});
