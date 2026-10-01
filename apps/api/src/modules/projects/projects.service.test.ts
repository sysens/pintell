import { Test } from '@nestjs/testing';
import { type NoticeSource, projectResponseSchema } from '@pintell/contracts';
import { getLoggerToken } from 'nestjs-pino';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { NoticeCatalogRepository, type NoticeRef } from '../catalog/notice-catalog.repository.js';
import { listRow } from '../catalog/testing/fixtures.js';
import {
  type ProjectRecord,
  ProjectsRepository,
  type TeamLeadRecord,
} from './projects.repository.js';
import { ProjectsService } from './projects.service.js';

function project(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 'P123456',
    source: 'worldbank',
    name: 'Water Supply Project',
    description: null,
    country: 'Uzbekistan',
    status: 'Active',
    lendingInstrument: 'Investment Project Financing',
    implementingAgency: 'Ministry of Water',
    teamLeadRaw: 'Mohini Kak, Aziz Karimov',
    sectors: ['Water supply'],
    sectorKeys: ['water_urban'],
    themes: [],
    contactEmail: null,
    totalAmountUsd: '150000000.00',
    commitmentAmountUsd: null,
    boardApprovalDate: '2024-05-01',
    closingDate: null,
    esrsReportNo: 'ESRSC01234',
    esrsDate: '2024-01-15',
    esrsTitle: null,
    esrsPdfUrl: 'https://documents.worldbank.org/esrs.pdf',
    esrsPageUrl: null,
    documentsCount: 12,
    projectUrl: 'https://projects.worldbank.org/en/projects-operations/project-detail/P123456',
    fetchedAt: new Date('2026-09-01T00:00:00.000Z'),
    documentsFetchedAt: null,
    ...overrides,
  };
}

const lead: TeamLeadRecord = {
  projectId: 'P123456',
  position: 0,
  key: 'mohini kak',
  name: 'Mohini Kak',
  title: 'Senior Water Specialist',
  unit: 'Water GP',
  dutyStation: 'Tashkent',
  email: 'mkak@worldbank.org',
  emailSource: 'pattern',
  profileUrl: null,
  links: [],
};

async function setUp(stored: ProjectRecord | null, source: NoticeSource | null = 'worldbank') {
  const jobs: object[] = [];
  const moduleRef = await Test.createTestingModule({
    providers: [
      ProjectsService,
      {
        provide: ProjectsRepository,
        useValue: {
          findProject: () => Promise.resolve(stored),
          teamLeadsOf: () => Promise.resolve([lead]),
          documentsOf: () => Promise.resolve([]),
          esrsContactText: () =>
            Promise.resolve('III. CONTACT POINT World Bank Contact: Mohini Kak'),
          noticeSourceOf: () => Promise.resolve(source),
        },
      },
      {
        provide: NoticeCatalogRepository,
        useValue: {
          listRows: () => Promise.resolve([listRow()]),
          count: () => Promise.resolve(31),
        },
      },
      {
        provide: JobsService,
        useValue: {
          enqueue: (_queue: string, _name: string, input: object) => {
            jobs.push(input);
            return Promise.resolve({
              id: 'job',
              queue: 'ingest',
              name: 'sync-project',
              deduplicated: false,
            });
          },
        },
      },
      { provide: getLoggerToken(ProjectsService.name), useValue: silentLog },
    ],
  }).compile();
  return { service: moduleRef.get(ProjectsService), jobs };
}

const ref = (source: NoticeSource, projectId: string | null): NoticeRef => ({
  ...listRow({ source }),
  projectId,
});

describe('ProjectsService', () => {
  it('answers a mirrored project with its leads, documents and newest notices', async () => {
    const { service, jobs } = await setUp(project());
    const response = await service.detail('P123456', 'req_1');
    expect(projectResponseSchema.parse(response)).toEqual(response);
    if (response.state !== 'ready') {
      throw new Error('expected a mirrored project');
    }
    expect(response.project.teamLeads).toEqual([{ name: 'Mohini Kak', slug: 'mohini-kak' }]);
    expect(response.project.esrs).toMatchObject({ title: 'ESRSC01234', reportNo: 'ESRSC01234' });
    expect(response.project.noticesTotal).toBe(31);
    expect(jobs).toEqual([]);
  });

  it('queues the mirror for a Bank project a notice names, once', async () => {
    const { service, jobs } = await setUp(null);
    expect(await service.detail('P123456', 'req_1')).toEqual({
      state: 'pending',
      projectId: 'P123456',
      queued: true,
    });
    expect(jobs).toEqual([{ projectId: 'P123456' }]);
  });

  it('leaves a failing mirror to the worker’s own backoff', async () => {
    const { service, jobs } = await setUp(project({ fetchedAt: null }));
    expect(await service.detail('P123456', 'req_1')).toMatchObject({
      state: 'pending',
      queued: false,
    });
    expect(jobs).toEqual([]);
  });

  it('answers 404 for a project no notice names, or one the Bank cannot mirror', async () => {
    await expect((await setUp(null, null)).service.detail('P999999', 'r')).rejects.toBeInstanceOf(
      AppError,
    );
    await expect((await setUp(null, 'adb')).service.detail('57120-001', 'r')).rejects.toMatchObject(
      {
        status: 404,
      },
    );
  });

  it('reports no project block for ADB project numbers instead of promising a mirror', async () => {
    const { service, jobs } = await setUp(null);
    expect(await service.forTender(ref('adb', '57120-001'), 'r')).toEqual({ state: 'none' });
    expect(await service.forTender(ref('worldbank', null), 'r')).toEqual({ state: 'none' });
    expect(jobs).toEqual([]);
  });

  it('reads the parent project and its ESRS for the contact tiers', async () => {
    const { service } = await setUp(project());
    const context = await service.context('P123456');
    expect(context?.teamLeadNames).toEqual(['Mohini Kak']);
    expect(context?.enrichment[0]).toMatchObject({
      workEmail: 'mkak@worldbank.org',
      emailSource: 'pattern',
    });
    expect(context?.esrsText).toContain('CONTACT POINT');
  });
});
