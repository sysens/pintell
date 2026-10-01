import type { JsonObject, JsonValue } from '@pintell/contracts';

import { parseCalendarDate } from '../shared/dates.js';
import { contentHash } from '../shared/hash.js';
import {
  NOTICE_FIELD_LIMITS as LIMITS,
  cleanText,
  escapeHtml,
  firstNonBlank,
} from '../shared/text.js';
import type { SyncRunStats } from '../sync/run-stats.js';
import type { SourceNotice } from '../types.js';
import { projectPageUrl, projectSectorNames } from './project-mapper.js';
import type { WorldBankProjectsClient } from './projects-client.js';
import { worldBankSectorKeys } from './sectors.js';

/** The notice type a pipeline project is stored under. */
export const PIPELINE_NOTICE_TYPE = 'Pipeline Project';
const PROJECT_ID = /^P\d{6}$/u;

export function pipelineNoticeId(projectId: string): string {
  return `WB-PIPELINE-${projectId}`;
}

/** v3 lists names as a string, a comma-joined string, or an array of either. */
function joined(value: JsonValue | undefined): string {
  return Array.isArray(value) ? value.map((item) => cleanText(item)).join(', ') : cleanText(value);
}

/**
 * A project in the Bank's pipeline as a potential opportunity: not approved,
 * so nothing is procured yet, but the borrower, its agency and the sectors
 * say what will be. Its text is the Bank's own (objective and abstract); the
 * stage it has reached is its status. Null for a record without a project id.
 */
export function mapPipelineProject(record: JsonObject): SourceNotice | null {
  const projectId = cleanText(record.id, LIMITS.projectId);
  if (!PROJECT_ID.test(projectId)) {
    return null;
  }
  const name = cleanText(record.project_name);
  const country = cleanText(record.countryshortname, LIMITS.country);
  const sectorLabels = projectSectorNames(record);
  const paragraphs = [cleanText(record.pdo), cleanText(record.project_abstract)].filter(
    (text) => text !== '',
  );
  return {
    id: pipelineNoticeId(projectId),
    source: 'worldbank',
    noticeType: PIPELINE_NOTICE_TYPE,
    noticeStatus: firstNonBlank(
      cleanText(record.last_stage_reached_name, LIMITS.noticeStatus),
      'Pipeline',
    ),
    language: 'English',
    title: firstNonBlank(name, projectId),
    description: cleanText(record.pdo),
    noticeDate: parseCalendarDate(cleanText(record.public_disclosure_date)),
    submissionDate: null,
    deadlineDate: null,
    deadlineTimeRaw: '',
    deadlineTimeZoneHint: null,
    countries: country === '' ? [] : [country],
    country,
    projectId,
    projectName: name,
    bidReference: '',
    procurementGroup: '',
    procurementMethodCode: '',
    procurementMethodName: '',
    contact: {
      name: joined(record.teamleadname),
      organization: cleanText(record.impagency, LIMITS.contactOrganization),
      email: '',
      phone: '',
      address: '',
      country,
      webUrl: '',
    },
    bodyHtml: paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join(''),
    bodyText: null,
    estimatedValue: null,
    categoryHint: null,
    audienceHint: null,
    opportunity: {
      kind: 'potential',
      sectorLabels,
      sectors: worldBankSectorKeys(sectorLabels),
      budgetType: null,
      details: null,
    },
    attachments: [],
    sourceUrl: projectPageUrl(projectId),
    listingHash: null,
    contentHash: contentHash(record),
    rawPayload: record,
  };
}

export interface PipelineReadOptions {
  readonly client: Pick<WorldBankProjectsClient, 'fetchPipeline'>;
  /** Countries to read; null for every country. */
  readonly countries: readonly string[] | null;
  /** Which of these projects already have notices of their own (not potential ones). */
  readonly withNotices: (projectIds: readonly string[]) => Promise<ReadonlySet<string>>;
  readonly stats: SyncRunStats;
  readonly signal?: AbortSignal;
}

/**
 * The Bank's pipeline as potential opportunities. A project that already has
 * notices of its own (a General Procurement Notice, an invitation) is past
 * potential and is left out, so it is never listed twice. `listedIds` are
 * every potential notice the pipeline still holds; any other is stale.
 */
export async function readWorldBankPipeline(
  options: PipelineReadOptions,
): Promise<{ readonly notices: SourceNotice[]; readonly listedIds: string[] }> {
  const { stats } = options;
  stats.pagesRequested += 1;
  const records = await options.client.fetchPipeline(options.countries, options.signal);
  stats.pagesFetched += 1;
  stats.noticesSeen += records.length;
  const mapped = records
    .map((record) => mapPipelineProject(record))
    .filter((notice): notice is SourceNotice => notice !== null);
  const advanced = await options.withNotices(mapped.map((notice) => notice.projectId));
  const notices = mapped.filter((notice) => !advanced.has(notice.projectId));
  // Unreadable records and projects past potential alike.
  stats.skipped += records.length - notices.length;
  return { notices, listedIds: notices.map((notice) => notice.id) };
}
