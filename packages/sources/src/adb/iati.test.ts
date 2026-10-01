import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ProjectMirrorResult } from '../types.js';
import { resolveAdbConfig } from './config.js';
import { givenNameFirst, iatiActivitiesFor } from './iati-parser.js';
import { AdbProjectsClient, projectFromActivities } from './projects.js';
import { PROJECT_PAGE } from './__fixtures__/project-page.js';

const XML = readFileSync(new URL('./__fixtures__/iati-activities.xml', import.meta.url), 'utf8');

describe('iatiActivitiesFor', () => {
  it('parses only the wanted projects’ activities out of a country file', () => {
    const activities = iatiActivitiesFor(XML, new Set(['53261-001']));
    expect(activities.map((activity) => activity.identifier)).toEqual([
      'XM-DAC-46004-53261-001-LN4270',
      'XM-DAC-46004-53261-001-GRNT0869',
    ]);
  });

  it('reads status, officer, agency, sectors, dates, commitment and documents', () => {
    const [loan] = iatiActivitiesFor(XML, new Set(['59508-001']));
    expect(loan).toMatchObject({
      projectNumber: '59508-001',
      title: 'Project Preparation Assistance Facility',
      status: 'Approved',
      officerName: 'Vijay Kumar Akasam',
      officerEmail: 'officer@example.org',
      implementingAgency: 'General Department of International Cooperation and Debt Management',
      approvalDate: '2026-03-16',
      closingDate: '2033-06-30',
      commitmentUsd: 15_000_000,
    });
    expect(loan?.sectorCodes).toContain('14031');
    expect(loan?.description).toMatch(/^The Project Preparation Assistance Facility/u);
    // Links to the project page's own tabs are not documents.
    expect(loan?.documents.map((document) => document.title)).toEqual([
      'Loan Agreement (Ordinary Resources)',
    ]);
    expect(loan?.documents[0]).toMatchObject({ isFile: true, date: '2026-05-31', language: 'en' });
  });

  it('turns "Family, Given" round and leaves other names alone', () => {
    expect(givenNameFirst('Akasam, Vijay Kumar')).toBe('Vijay Kumar Akasam');
    expect(givenNameFirst('Alvin Lopez')).toBe('Alvin Lopez');
    expect(givenNameFirst('A, B, C')).toBe('A, B, C');
  });
});

describe('projectFromActivities', () => {
  it('merges a project’s financings: one page, summed commitments, sectors mapped', () => {
    const project = projectFromActivities(
      '53261-001',
      iatiActivitiesFor(XML, new Set(['53261-001'])),
      'Cambodia',
    );
    expect(project).toMatchObject({
      id: '53261-001',
      source: 'adb',
      name: 'Sustainable Coastal and Marine Fisheries Project',
      country: 'Cambodia',
      commitmentUsd: 63_000_000,
      approvalDate: '2022-12-22',
      projectUrl: 'https://www.adb.org/projects/53261-001/main',
    });
    expect(project?.sectors).toEqual(expect.arrayContaining(['agriculture', 'water_urban']));
  });

  it('is null for a project the file does not carry', () => {
    expect(projectFromActivities('56269-001', [], '')).toBeNull();
  });
});

describe('AdbProjectsClient.mirror', () => {
  let agent: MockAgent;

  beforeEach(() => {
    agent = new MockAgent();
    agent.disableNetConnect();
  });

  afterEach(async () => {
    await agent.close();
  });

  it('reads one file per country and tells an absent project from an unreadable file', async () => {
    const pool = agent.get('https://www.adb.org');
    pool.intercept({ path: '/iati/iati-activities-kh.xml' }).reply(200, XML);
    pool.intercept({ path: '/iati/iati-activities-reg.xml' }).reply(403, 'challenge');
    const client = new AdbProjectsClient(resolveAdbConfig(), {
      dispatcher: agent,
      sleep: () => Promise.resolve(),
    });

    const results: ProjectMirrorResult[] = [];
    for await (const result of client.mirror([
      { id: '53261-001', country: 'Cambodia' },
      { id: '59508-001', country: 'Cambodia' },
      { id: '11111-001', country: 'Cambodia' },
      { id: '56269-001', country: '' },
    ])) {
      results.push(result);
    }

    expect(results.map((result) => [result.id, result.ok && result.project !== null])).toEqual([
      ['53261-001', true],
      ['59508-001', true],
      ['11111-001', false],
      ['56269-001', false],
    ]);
    expect(results[2]).toMatchObject({ ok: true, project: null });
    expect(results[3]).toMatchObject({ ok: false, error: { status: 403 } });
  });

  it('uses the browser only for projects absent from IATI or blocked at the XML file', async () => {
    const pool = agent.get('https://www.adb.org');
    pool.intercept({ path: '/iati/iati-activities-kh.xml' }).reply(200, XML);
    pool.intercept({ path: '/iati/iati-activities-reg.xml' }).reply(403, 'challenge');
    const browserIds: string[][] = [];
    const client = new AdbProjectsClient(
      resolveAdbConfig(),
      { dispatcher: agent, sleep: () => Promise.resolve() },
      {
        readMany: (ids) => {
          browserIds.push([...ids]);
          return Promise.resolve(
            new Map(
              ids.map((id) => [
                id,
                {
                  id,
                  html: id === '52317-001' ? PROJECT_PAGE : null,
                  error: id === '52317-001' ? null : 'Cloudflare blocked the browser session',
                },
              ]),
            ),
          );
        },
      },
    );
    const results: ProjectMirrorResult[] = [];
    for await (const result of client.mirror([
      { id: '53261-001', country: 'Cambodia' },
      { id: '52317-001', country: 'Cambodia' },
      { id: '56269-001', country: '' },
    ]))
      results.push(result);
    expect(browserIds).toEqual([['52317-001', '56269-001']]);
    expect(results).toHaveLength(3);
    expect(results[0]).toMatchObject({ ok: true, id: '53261-001' });
    expect(results[1]).toMatchObject({ ok: true, id: '52317-001', project: { status: 'Active' } });
    expect(results[2]).toMatchObject({ ok: false, id: '56269-001' });
  });
});
