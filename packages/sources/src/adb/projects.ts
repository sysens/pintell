import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure, UpstreamParseError } from '../errors.js';
import { CookieJar } from '../http/cookie-jar.js';
import { HttpClient } from '../http/http-client.js';
import type { TransportOptions } from '../http/http-types.js';
import { ADB_RETRY_POLICY } from '../http/retry-policy.js';
import { mapSectors } from '../shared/opportunity.js';
import { PLAIN_COUNTRY_CONTEXT, firstNonBlank } from '../shared/text.js';
import type {
  CountryContext,
  DueProject,
  ProjectMirrorResult,
  ProjectRegistry,
  SourceProject,
} from '../types.js';
import type { AdbConfig } from './config.js';
import { ADB_COUNTRY_CODES, isExecuting } from './countries.js';
import type { CsrnRecord } from './csrn-reader.js';
import { type IatiActivity, iatiActivitiesFor } from './iati-parser.js';
import type { CsrnRow } from './listing-parser.js';
import { ADB_SECTOR_TABLE, sectorsFromDacCodes } from './sectors.js';
import type { AdbProjectPageReader } from './browser-reader.js';
import { projectFromPage } from './project-page.js';

/** ADB's IATI file per member, by ADB's own country code; everything else is in `reg`. */
const IATI_FILES: Readonly<Record<string, string>> = {
  AFG: 'af',
  ARM: 'am',
  AZE: 'az',
  BAN: 'bd',
  BHU: 'bt',
  COO: 'ck',
  PRC: 'cn',
  FIJ: 'fj',
  FSM: 'fm',
  GEO: 'ge',
  IND: 'in',
  INO: 'id',
  KGZ: 'kg',
  CAM: 'kh',
  KIR: 'ki',
  KAZ: 'kz',
  LAO: 'la',
  SRI: 'lk',
  RMI: 'mh',
  MYA: 'mm',
  MON: 'mn',
  MLD: 'mv',
  NEP: 'np',
  NAU: 'nr',
  PNG: 'pg',
  PHI: 'ph',
  PAK: 'pk',
  PAL: 'pw',
  SOL: 'sb',
  THA: 'th',
  TAJ: 'tj',
  TIM: 'tl',
  TKM: 'tm',
  TON: 'to',
  TUV: 'tv',
  UZB: 'uz',
  VIE: 'vn',
  VAN: 'vu',
  SAM: 'ws',
};
const REGIONAL_FILE = 'reg';

/** ADB's public page for a project number. */
export function adbProjectUrl(projectId: string): string {
  return `https://www.adb.org/projects/${encodeURIComponent(projectId)}/main`;
}

/**
 * The project as one CSRN states it: enough to show before, or instead of,
 * the IATI record (ADB publishes most technical assistance there not at all).
 */
export function csrnProject(
  row: CsrnRow,
  record: CsrnRecord,
  sectorLabels: readonly string[],
  country: string,
): SourceProject | null {
  if (row.projectId === '') {
    return null;
  }
  const { profile } = record;
  const agency = profile.agencies.find(isExecuting) ?? profile.agencies[0];
  return {
    id: row.projectId,
    source: 'adb',
    name: firstNonBlank(profile.selectionTitle, row.title),
    description: '',
    country,
    status: '',
    implementingAgency: agency?.name ?? '',
    officerName: profile.officerName,
    officerEmail: profile.officerEmail,
    sectorLabels: [...sectorLabels],
    sectors: mapSectors(sectorLabels, ADB_SECTOR_TABLE),
    approvalDate: null,
    closingDate: null,
    commitmentUsd: null,
    projectUrl: row.projectUrl === '' ? adbProjectUrl(row.projectId) : row.projectUrl,
    documents: null,
  };
}

/** A project's financings merged into one project: they share its title, officer and page. */
export function projectFromActivities(
  projectId: string,
  activities: readonly IatiActivity[],
  country: string,
): SourceProject | null {
  const [first] = activities;
  if (first === undefined) {
    return null;
  }
  const documents = new Map(
    activities
      .flatMap((activity) => activity.documents)
      .map((document) => [document.url, document]),
  );
  const commitments = activities.flatMap((activity) =>
    activity.commitmentUsd === null ? [] : [activity.commitmentUsd],
  );
  const pick = (read: (activity: IatiActivity) => string): string =>
    firstNonBlank(...activities.map(read));
  return {
    id: projectId,
    source: 'adb',
    name: pick((activity) => activity.title),
    description: pick((activity) => activity.description),
    country,
    status: pick((activity) => activity.status),
    implementingAgency: pick((activity) => activity.implementingAgency),
    officerName: pick((activity) => activity.officerName),
    officerEmail: pick((activity) => activity.officerEmail),
    sectorLabels: [],
    sectors: sectorsFromDacCodes(activities.flatMap((activity) => activity.sectorCodes)),
    approvalDate: earliest(activities.map((activity) => activity.approvalDate)),
    closingDate: latest(activities.map((activity) => activity.closingDate)),
    // A total missing one financing would understate the project: all or none.
    commitmentUsd:
      commitments.length === activities.length
        ? commitments.reduce((sum, value) => sum + value, 0)
        : null,
    projectUrl: adbProjectUrl(projectId),
    documents: [...documents.values()],
  };
}

function earliest(dates: readonly (string | null)[]): string | null {
  return dates.filter((date) => date !== null).sort()[0] ?? null;
}

function latest(dates: readonly (string | null)[]): string | null {
  return (
    dates
      .filter((date) => date !== null)
      .sort()
      .at(-1) ?? null
  );
}

/**
 * ADB projects from its IATI activity files. A project absent from IATI (or
 * whose IATI file failed) is read from the public page through an optional
 * browser reader; the CMS listing and IATI requests still use plain HTTP.
 */
export class AdbProjectsClient implements ProjectRegistry {
  private readonly http: HttpClient;

  constructor(
    private readonly config: Pick<
      AdbConfig,
      'iatiUrlTemplate' | 'maxIatiBytes' | 'userAgent' | 'fileTimeoutMs' | 'requestGapMs'
    >,
    transport: TransportOptions = {},
    private readonly pageReader?: AdbProjectPageReader,
  ) {
    this.http = new HttpClient({
      upstream: 'adb',
      userAgent: config.userAgent,
      timeoutMs: config.fileTimeoutMs,
      retry: ADB_RETRY_POLICY,
      maxResponseBytes: config.maxIatiBytes,
      headers: { accept: 'application/xml,text/xml' },
      cookieJar: new CookieJar(transport.clock),
      requestGapMs: config.requestGapMs,
      ...transport,
    });
  }

  /**
   * `project: null` is an answer — the file does not carry the project (most
   * technical assistance) — distinct from a file that could not be read,
   * which fails each project it would have served.
   */
  async *mirror(
    due: readonly DueProject[],
    options: { readonly countries?: CountryContext; readonly signal?: AbortSignal } = {},
  ): AsyncGenerator<ProjectMirrorResult> {
    const files = iatiFileIndex(options.countries ?? PLAIN_COUNTRY_CONTEXT);
    const byFile = new Map<string, DueProject[]>();
    const browserDue: DueProject[] = [];
    for (const project of due) {
      const file = files.get(project.country) ?? REGIONAL_FILE;
      byFile.set(file, [...(byFile.get(file) ?? []), project]);
    }
    for (const [file, projects] of byFile) {
      let xml: string;
      try {
        const url = this.config.iatiUrlTemplate.replace('{code}', file);
        xml = (await this.http.getText(url, { signal: options.signal })).text;
      } catch (caught) {
        const error = expectUpstreamFailure(ensureError(caught));
        for (const project of projects) {
          if (this.pageReader === undefined) {
            yield { ok: false, id: project.id, error };
          } else {
            browserDue.push(project);
          }
        }
        continue;
      }
      const activities = iatiActivitiesFor(xml, new Set(projects.map((project) => project.id)));
      for (const project of projects) {
        const own = activities.filter((activity) => activity.projectNumber === project.id);
        const mirrored = projectFromActivities(project.id, own, project.country);
        if (mirrored === null && this.pageReader !== undefined) {
          browserDue.push(project);
          continue;
        }
        yield {
          ok: true,
          id: project.id,
          project: mirrored,
        };
      }
    }
    if (this.pageReader === undefined) return;
    for (let start = 0; start < browserDue.length; start += 20) {
      const batch = browserDue.slice(start, start + 20);
      let pages: Awaited<ReturnType<AdbProjectPageReader['readMany']>>;
      try {
        pages = await this.pageReader.readMany(
          batch.map((project) => project.id),
          options.signal,
        );
      } catch (caught) {
        const error = expectUpstreamFailure(ensureError(caught));
        for (const project of batch) yield { ok: false, id: project.id, error };
        continue;
      }
      for (const project of batch) {
        const page = pages.get(project.id);
        if (!page?.html) {
          yield {
            ok: false,
            id: project.id,
            error: new UpstreamParseError(
              'adb',
              'project page',
              page?.error ?? 'browser returned no page',
              adbProjectUrl(project.id),
            ),
          };
          continue;
        }
        try {
          yield {
            ok: true,
            id: project.id,
            project: projectFromPage(project.id, project.country, page.html),
          };
        } catch (caught) {
          yield { ok: false, id: project.id, error: expectUpstreamFailure(ensureError(caught)) };
        }
      }
    }
  }
}

/** Country name (as the host spells it) → the IATI file that country's projects are in. */
function iatiFileIndex(countries: CountryContext): Map<string, string> {
  return new Map(
    Object.entries(IATI_FILES).flatMap(([code, file]) => {
      const name = ADB_COUNTRY_CODES[code];
      return name === undefined ? [] : [[countries.canonicalCountry(name), file] as const];
    }),
  );
}
