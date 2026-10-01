import { describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { resolveRunStatus } from '../sync/run-stats.js';
import { DETAIL, Mirror, ROWS, fakeCms } from './__fixtures__/fake-cms.js';

describe('walkAdbNotices with the listing sector filter', () => {
  const sectors = { '120545': ['Education'], '123835': ['Health and social protection'] };

  it('files new notices under the sectors the filter names, mapped to Pintell keys', async () => {
    const mirror = new Mirror();
    const stats = await mirror.sync(fakeCms(ROWS, DETAIL, { sectors }).cms, { filter: true });

    const notice = mirror.rows.get('ADB-CSRN-123835')?.notice;
    expect(notice?.opportunity).toMatchObject({
      sectorLabels: ['Health and social protection'],
      sectors: ['health', 'social_protection'],
    });
    expect(stats.sectorsMapped).toBe(2);
  });

  it('re-files an unchanged notice, unread, when a new notice brings the filters', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS.slice(0, 1), DETAIL, { sectors }).cms, { filter: true });
    const moved = { ...sectors, '120545': ['Energy', 'Finance'] };
    const { cms, detailCalls } = fakeCms(ROWS, DETAIL, { sectors: moved });
    await mirror.sync(cms, { filter: true });

    expect(detailCalls).toEqual(['123835']);
    expect(mirror.sectorLabels('ADB-CSRN-120545')).toEqual(['Energy', 'Finance']);
    expect(mirror.sectorLabels('ADB-CSRN-123835')).toEqual(['Health and social protection']);
  });

  it('keeps the stored sectors when a re-read cannot read the sector filter', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS, DETAIL, { sectors }).cms, { filter: true });
    const extended = ROWS.map((row, index) =>
      index === 0 ? { ...row, deadline: '30-Sep-2026 11:59 PM' } : row,
    );
    const failure = new UpstreamParseError('adb', 'sector filter', 'lost Energy mid-walk');
    const { cms, detailCalls } = fakeCms(extended, DETAIL, { sectors: failure });
    await mirror.sync(cms, { filter: true });

    expect(detailCalls).toEqual(['120545']);
    expect(mirror.rows.get('ADB-CSRN-120545')?.notice.opportunity).toMatchObject({
      sectorLabels: ['Education'],
      sectors: ['education'],
    });
  });

  it('makes the run partial when the sector filter cannot be read', async () => {
    const failure = new UpstreamParseError('adb', 'sector filter', 'lost Energy mid-walk');
    const stats = await new Mirror().sync(fakeCms(ROWS, DETAIL, { sectors: failure }).cms, {
      filter: true,
    });

    expect(stats).toMatchObject({ sectorFilterFailed: true, countryFilterFailed: false });
    expect(stats.errors[0]).toMatch(/^sector filter: .*lost Energy mid-walk/u);
    expect(resolveRunStatus(stats)).toBe('partial');
  });
});

describe('walkAdbNotices file capture and projects', () => {
  it('counts captured, unchanged and failed files, and a failed file makes the run partial', async () => {
    const files = { captured: 3, unchanged: 1, failures: ['RFP Section 1.pdf: timeout'] };
    const stats = await new Mirror().sync(fakeCms(ROWS, DETAIL, { files }).cms);

    expect(stats).toMatchObject({ filesCaptured: 6, filesUnchanged: 2, filesFailed: 2 });
    expect(stats.errors).toContain('ADB-CSRN-120545 file RFP Section 1.pdf: timeout');
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('states each read notice’s project, once per project', async () => {
    const mirror = new Mirror();
    await mirror.sync(fakeCms(ROWS, DETAIL).cms);

    expect([...mirror.projects.keys()].sort()).toEqual(['54045-001', '59386-001']);
    expect(mirror.projects.get('54045-001')).toMatchObject({
      source: 'adb',
      name: 'Supporting the Delivery of Skills Development Project',
      officerName: 'Sharif Alam',
      implementingAgency: 'Ministry of Finance',
      projectUrl: 'https://www.adb.org/projects/54045-001/main',
      documents: null,
    });
  });
});
