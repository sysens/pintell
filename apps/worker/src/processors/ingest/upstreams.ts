import { DEFAULT_LOGO_CLIENT_CONFIG, LogoClient, type ProjectRegistry } from '@pintell/sources';
import {
  AdbBrowserReader,
  AdbCmsClient,
  type AdbConfig,
  AdbProjectsClient,
  resolveAdbConfig,
} from '@pintell/sources/adb';
import { AiibClient, type AiibConfig, resolveAiibConfig } from '@pintell/sources/aiib';
import { fileURLToPath } from 'node:url';
import {
  describeSessionEvent,
  type EbrdExerciseReader,
  EbrdClient,
  EbrdProxyClient,
  EbrdHttpClient,
  ebrdOtpFromMailbox,
  type EbrdConfig,
  resolveEbrdConfig,
} from '@pintell/sources/ebrd';
import {
  resolveStaffPageConfig,
  resolveWorldBankConfig,
  resolveWorldBankProjectsConfig,
  StaffPageClient,
  type WorldBankConfig,
  WorldBankNoticesClient,
  WorldBankProjectsClient,
  type WorldBankProjectsConfig,
} from '@pintell/sources/worldbank';
import type { Logger } from '@pintell/server-kit';
import { Inject, Injectable, Optional } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { LOGGER, WORKER_SETTINGS } from '../../infra/tokens.js';

/**
 * Notes a portal client raises between jobs. The ingest queue runs one job at a
 * time, so what a run takes when it ends happened during that run.
 */
export class SessionNotes {
  #notes: string[] = [];

  add(note: string): void {
    this.#notes.push(note);
  }

  take(): readonly string[] {
    const notes = this.#notes;
    this.#notes = [];
    return notes;
  }
}

/**
 * The upstream clients and their configuration, built once per process with
 * the worker's user agent. Handlers take the narrow `Pick` of each client they
 * call, so tests hand in scripted doubles instead of network clients.
 */
@Injectable()
export class Upstreams {
  readonly worldBankConfig: WorldBankConfig;
  readonly worldBank: Pick<WorldBankNoticesClient, 'iteratePages' | 'fetchPage'>;
  readonly adbConfig: AdbConfig;
  readonly adb: Pick<AdbCmsClient, 'iterateListingPages' | 'readCsrn' | 'assignments'>;
  /** ADB's IATI registry with a browser fallback for projects absent there. */
  readonly adbProjects: ProjectRegistry;
  readonly ebrdConfig: EbrdConfig;
  readonly ebrd: Pick<EbrdClient, 'fetchListing' | 'fetchDetail' | 'noticeUrl'>;
  /** The signed-in exercise reads; null without an ECEPP account (`EBRD_EMAIL`). */
  readonly ebrdExercises: EbrdExerciseReader | null;
  readonly aiibConfig: AiibConfig;
  readonly aiib: Pick<AiibClient, 'fetchListing'>;
  readonly projectsConfig: WorldBankProjectsConfig;
  readonly projects: Pick<
    WorldBankProjectsClient,
    'fetchProject' | 'fetchDocuments' | 'fetchPipeline'
  >;
  readonly staff: Pick<StaffPageClient, 'lookup'>;
  /** Each bank's logo, from its own website. */
  readonly logos: Pick<LogoClient, 'fetch'>;
  /** ECEPP session renewals and discards, until the EBRD run that saw them takes them. */
  readonly ebrdSessionNotes = new SessionNotes();

  constructor(
    @Inject(WORKER_SETTINGS) settings: WorkerSettings,
    @Optional() @Inject(LOGGER) logger?: Pick<Logger, 'warn'>,
  ) {
    const { userAgent, tunables } = settings;
    // Why the pool left a proxy: without it a run that crawls from exit to exit
    // (ECEPP refusing each one, or downloads timing out) looks only like a slow run.
    const onRotate = (exit: string, attempt: number, reason: string): void => {
      logger?.warn(
        { source: 'ebrd', exit, attempt, reason },
        'proxy exit dropped, trying the next',
      );
    };
    this.worldBankConfig = resolveWorldBankConfig({ ...tunables.worldBank, userAgent });
    this.worldBank = new WorldBankNoticesClient(this.worldBankConfig);
    this.adbConfig = resolveAdbConfig({ ...tunables.adb, userAgent });
    const browser = new AdbBrowserReader({
      python: settings.adbBrowser.python,
      scriptPath: fileURLToPath(new URL('../../../browser/adb_project.py', import.meta.url)),
    });
    // Two separate switches: project pages sit behind Cloudflare and are read in
    // the browser often; the CMS needs it only when Imperva answers with its check.
    this.adb = new AdbCmsClient(
      this.adbConfig,
      {},
      settings.adbBrowser.cmsClearance ? browser : undefined,
    );
    const pageReader = settings.adbBrowser.enabled ? browser : undefined;
    this.adbProjects = new AdbProjectsClient(this.adbConfig, {}, pageReader);
    this.ebrdConfig = resolveEbrdConfig({ ...tunables.ebrd, userAgent });
    const signedIn =
      settings.ebrdCredentials === undefined
        ? null
        : new EbrdHttpClient(this.ebrdConfig, {
            credentials: settings.ebrdCredentials,
            ...(settings.ebrdOtp === undefined
              ? {}
              : { otp: ebrdOtpFromMailbox(settings.ebrdOtp) }),
            ...(settings.webshare === undefined ? {} : { webshare: settings.webshare }),
            onRotate,
            onSession: (event) => {
              this.ebrdSessionNotes.add(describeSessionEvent(event));
            },
          });
    this.ebrdExercises = signedIn;
    this.ebrd =
      signedIn ??
      (settings.webshare === undefined
        ? new EbrdClient(this.ebrdConfig)
        : new EbrdProxyClient(this.ebrdConfig, settings.webshare));
    this.aiibConfig = resolveAiibConfig({ ...tunables.aiib, userAgent });
    this.aiib = new AiibClient(this.aiibConfig);
    this.projectsConfig = resolveWorldBankProjectsConfig({ ...tunables.projects, userAgent });
    this.projects = new WorldBankProjectsClient(this.projectsConfig);
    this.staff = new StaffPageClient(resolveStaffPageConfig({ userAgent }));
    this.logos = new LogoClient({ ...DEFAULT_LOGO_CLIENT_CONFIG, userAgent });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.ebrd instanceof EbrdProxyClient || this.ebrd instanceof EbrdHttpClient) {
      await this.ebrd.close();
    }
  }
}
