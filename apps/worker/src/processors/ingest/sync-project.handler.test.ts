import type { JsonObject } from '@pintell/contracts';
import { UpstreamHttpError } from '@pintell/sources';
import type { StaffPageLookup } from '@pintell/sources/worldbank';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import { fakeUpstreams } from '../../testing/fakes-ingest.js';
import {
  type NamedTeamLead,
  namedTeamLeads,
  type ProjectDocumentInsert,
  type ProjectUpdate,
} from './project-rows.js';
import { ProjectStore } from './project-store.js';
import { STAFF_PAGE_REFRESH_DAYS, SyncProjectHandler } from './sync-project.handler.js';

const NOW = new Date('2026-09-24T12:00:00.000Z');

const PROJECT: JsonObject = {
  id: 'P167598',
  project_name: 'Primary Health Care Quality Improvement Program',
  countryshortname: 'Kyrgyz Republic',
  status: 'Active',
  teamleadname: 'Aigerim Sadykova, John Smith',
  url: 'https://projects.worldbank.org/en/projects-operations/project-detail/P167598',
};

class MemoryProjects extends ProjectStore {
  readonly saved: {
    projectId: string;
    project: ProjectUpdate;
    documents: readonly ProjectDocumentInsert[];
    leads: readonly NamedTeamLead[] | null;
  }[] = [];
  readonly staffSaved: { key: string; status: StaffPageLookup['status'] }[] = [];
  staleBefore: Date | null = null;

  constructor(
    private readonly previousErrors: number | null,
    private readonly dueKeys: readonly string[] = [],
  ) {
    super();
  }

  errorCount(): Promise<number | null> {
    return Promise.resolve(this.previousErrors);
  }

  save(
    projectId: string,
    project: ProjectUpdate,
    documents: readonly ProjectDocumentInsert[],
    leads: readonly NamedTeamLead[] | null,
  ): Promise<void> {
    this.saved.push({ projectId, project, documents, leads });
    return Promise.resolve();
  }

  staffCheckDue(keys: readonly string[], staleBefore: Date): Promise<string[]> {
    this.staleBefore = staleBefore;
    return Promise.resolve(keys.filter((key) => this.dueKeys.includes(key)));
  }

  saveStaffLookup(key: string, lookup: StaffPageLookup): Promise<void> {
    this.staffSaved.push({ key, status: lookup.status });
    return Promise.resolve();
  }
}

function setup(options: {
  store: MemoryProjects;
  project?: () => Promise<JsonObject | null>;
  staff?: (name: string) => Promise<StaffPageLookup>;
}) {
  const lookups: string[] = [];
  const handler = new SyncProjectHandler(
    fakeUpstreams({
      projects: {
        fetchProject: options.project ?? (() => Promise.resolve(PROJECT)),
        fetchDocuments: () => Promise.resolve({ records: [], truncated: false }),
        fetchPipeline: () => Promise.resolve([]),
      },
      staff: {
        lookup: (name) => {
          lookups.push(name);
          return options.staff?.(name) ?? Promise.resolve({ status: 'no_url' });
        },
      },
    }),
    options.store,
    new FixedClock(NOW),
  );
  return { handler, lookups };
}

const LEAD_KEYS = namedTeamLeads('Aigerim Sadykova, John Smith').map((lead) => lead.key);

describe('SyncProjectHandler', () => {
  it('mirrors a project with its team leads and checks only the staff pages that are due', async () => {
    const store = new MemoryProjects(null, LEAD_KEYS.slice(0, 1));
    const { handler, lookups } = setup({
      store,
      staff: (name) => Promise.resolve({ status: 'not_found', url: `https://blogs.test/${name}` }),
    });
    const result = await handler.handle({ projectId: 'P167598' }, testContext());
    expect(result).toMatchObject({
      projectId: 'P167598',
      ok: true,
      failure: null,
      documents: 0,
      esrs: false,
      teamLeads: 2,
      staffChecked: 1,
      errorCount: 0,
    });
    expect(store.saved[0]?.leads?.map((lead) => lead.key)).toEqual(LEAD_KEYS);
    expect(store.saved[0]?.project).toMatchObject({ errorCount: 0, lastError: null });
    expect(lookups).toEqual(['Aigerim Sadykova']);
    expect(store.staffSaved).toEqual([{ key: LEAD_KEYS[0], status: 'not_found' }]);
    expect(store.staleBefore?.getTime()).toBe(NOW.getTime() - STAFF_PAGE_REFRESH_DAYS * 86_400_000);
  });

  it('records an upstream failure with a widening backoff instead of failing the job', async () => {
    const store = new MemoryProjects(2);
    const { handler, lookups } = setup({
      store,
      project: () =>
        Promise.reject(
          new UpstreamHttpError('worldbank-projects', 'https://search.test/projects', 503),
        ),
    });
    const result = await handler.handle({ projectId: 'P404040' }, testContext());
    expect(result).toMatchObject({ projectId: 'P404040', ok: false, errorCount: 3, teamLeads: 0 });
    expect(result.failure).toEqual(expect.stringContaining('503'));
    expect(store.saved[0]).toMatchObject({ projectId: 'P404040', leads: null });
    expect(store.saved[0]?.project.nextRetryAt).toBeInstanceOf(Date);
    expect(lookups).toEqual([]);
  });

  it('leaves a person due when the staff page lookup fails upstream', async () => {
    const store = new MemoryProjects(null, LEAD_KEYS);
    const { handler, lookups } = setup({
      store,
      staff: (name) =>
        Promise.resolve({
          status: 'failed',
          url: `https://blogs.test/${name}`,
          error: new UpstreamHttpError('worldbank-staff', 'https://blogs.test', 500),
        }),
    });
    const result = await handler.handle({ projectId: 'P167598' }, testContext());
    expect(lookups).toHaveLength(2);
    expect(result).toMatchObject({ ok: true, staffChecked: 0 });
    expect(store.staffSaved).toEqual([]);
  });
});
