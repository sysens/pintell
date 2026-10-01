import { type JsonObject, type JsonValue, ensureError } from '@pintell/contracts';
import type { z } from 'zod';

import { type Upstream, UpstreamParseError } from '../errors.js';
import { HttpClient } from '../http/http-client.js';
import type { TransportOptions } from '../http/http-types.js';
import { WORLDBANK_RETRY_POLICY } from '../http/retry-policy.js';
import { parseJsonTolerant } from '../shared/json.js';
import { parseCount } from '../shared/text.js';
import type { WorldBankProjectsConfig } from './config.js';
import {
  documentsResponseSchema,
  pipelineResponseSchema,
  projectsResponseSchema,
} from './projects-schema.js';

/**
 * Pages of documents read per project. A project publishes for a decade and
 * the legacy client read only the first 100, which can miss a late ESRS; ten
 * pages cover every project seen so far, and `truncated` says when one is not.
 */
const MAX_DOCUMENT_PAGES = 10;

/** The fields the documents API is asked for — everything the mapper reads, nothing else. */
const DOCUMENT_FIELDS = 'docna,docdt,pdfurl,txturl,display_title,docty,projectid,lang,guid,url';

/** 345 projects were in the pipeline worldwide when measured: ten pages leave room to triple. */
const MAX_PIPELINE_PAGES = 10;
const PIPELINE_ROWS = 100;
/** The fields `mapPipelineProject` reads. */
const PIPELINE_FIELDS = [
  'id',
  'project_name',
  'countryshortname',
  'boardapprovaldate',
  'fiscalyear',
  'project_abstract',
  'pdo',
  'impagency',
  'teamleadname',
  'major_sectors',
  'cons_serv_reqd_ind',
  'last_stage_reached_name',
  'public_disclosure_date',
].join(',');

export interface ProjectDocumentsPage {
  readonly records: readonly JsonObject[];
  /** Upstream holds more documents than `MAX_DOCUMENT_PAGES` reached. */
  readonly truncated: boolean;
}

/** The World Bank projects API and its documents (WDS) API, both keyed by project id. */
export class WorldBankProjectsClient {
  private readonly projects: HttpClient;
  private readonly documents: HttpClient;

  constructor(
    private readonly config: WorldBankProjectsConfig,
    transport: TransportOptions = {},
  ) {
    const shared = {
      userAgent: config.userAgent,
      timeoutMs: config.timeoutMs,
      retry: WORLDBANK_RETRY_POLICY,
      maxResponseBytes: config.maxResponseBytes,
      headers: { accept: 'application/json' },
      ...transport,
    };
    this.projects = new HttpClient({ ...shared, upstream: 'worldbank-projects' });
    this.documents = new HttpClient({ ...shared, upstream: 'worldbank-documents' });
  }

  /** The project record from v2, else v3; null when neither knows the project. */
  async fetchProject(projectId: string, signal?: AbortSignal): Promise<JsonObject | null> {
    return (
      (await this.projectRecord(this.config.projectsUrl, projectId, signal)) ??
      (await this.projectRecord(this.config.projectsV3Url, projectId, signal))
    );
  }

  private async projectRecord(
    endpoint: string,
    projectId: string,
    signal: AbortSignal | undefined,
  ): Promise<JsonObject | null> {
    const url = new URL(endpoint);
    url.searchParams.set('format', 'json');
    url.searchParams.set('id', projectId);
    // v3 answers a handful of fields unless asked for all; v2 ignores it.
    url.searchParams.set('fl', '*');
    const body = await fetchJson(
      this.projects,
      url,
      projectsResponseSchema,
      `project ${projectId}`,
      signal,
    );
    const projects = body.projects;
    if (!isRecord(projects)) {
      return null;
    }
    // Keyed by project id, in whatever casing upstream chose: take the record itself.
    return Object.values(projects).find(isRecord) ?? null;
  }

  /**
   * Every project in the Bank's pipeline (not yet approved), from v3: v2's
   * pipeline keeps projects that left it years ago. `countries` narrows it;
   * null reads every country. A pipeline larger than the pages allow is an
   * error, never a silently shortened list.
   */
  async fetchPipeline(
    countries: readonly string[] | null,
    signal?: AbortSignal,
  ): Promise<JsonObject[]> {
    const records: JsonObject[] = [];
    for (let page = 0; page < MAX_PIPELINE_PAGES; page += 1) {
      const url = new URL(this.config.projectsV3Url);
      url.searchParams.set('format', 'json');
      url.searchParams.set('status_exact', 'Pipeline');
      url.searchParams.set('fl', PIPELINE_FIELDS);
      url.searchParams.set('rows', String(PIPELINE_ROWS));
      url.searchParams.set('os', String(page * PIPELINE_ROWS));
      if (countries !== null) {
        url.searchParams.set('countryshortname_exact', countries.join('^'));
      }
      const body = await fetchJson(this.projects, url, pipelineResponseSchema, 'pipeline', signal);
      const found = Object.values(isRecord(body.projects) ? body.projects : {}).filter(isRecord);
      records.push(...found);
      const total = parseCount(body.total);
      if (found.length === 0 || total === null || records.length >= total) {
        return records;
      }
    }
    throw new UpstreamParseError(
      'worldbank-projects',
      'pipeline',
      `more than ${MAX_PIPELINE_PAGES * PIPELINE_ROWS} projects`,
      this.config.projectsV3Url,
    );
  }

  /** Every published document of a project, page by page. */
  async fetchDocuments(projectId: string, signal?: AbortSignal): Promise<ProjectDocumentsPage> {
    const records: JsonObject[] = [];
    const rows = this.config.documentsRows;
    for (let page = 0; page < MAX_DOCUMENT_PAGES; page += 1) {
      const url = new URL(this.config.documentsUrl);
      url.searchParams.set('format', 'json');
      url.searchParams.set('projectid', projectId);
      url.searchParams.set('rows', String(rows));
      url.searchParams.set('os', String(page * rows));
      url.searchParams.set('fl', DOCUMENT_FIELDS);
      const body = await fetchJson(
        this.documents,
        url,
        documentsResponseSchema,
        `documents of ${projectId}`,
        signal,
      );
      const found = Object.entries(body.documents ?? {})
        .filter(([key]) => key !== 'facets')
        .map(([, value]) => value)
        .filter(isRecord);
      records.push(...found);
      const total = parseCount(body.total);
      if (found.length === 0 || total === null || records.length >= total) {
        return { records, truncated: false };
      }
    }
    return { records, truncated: true };
  }
}

async function fetchJson<Schema extends z.ZodType>(
  http: HttpClient,
  url: URL,
  schema: Schema,
  context: string,
  signal: AbortSignal | undefined,
): Promise<z.output<Schema>> {
  const upstream: Upstream = http.upstream;
  const response = await http.getText(url.href, { signal });
  let body: JsonValue;
  try {
    body = parseJsonTolerant(response.text);
  } catch (caught) {
    throw new UpstreamParseError(
      upstream,
      context,
      'invalid JSON body',
      url.href,
      ensureError(caught),
    );
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new UpstreamParseError(upstream, context, parsed.error.message, url.href);
  }
  return parsed.data;
}

function isRecord(value: JsonValue | undefined): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
