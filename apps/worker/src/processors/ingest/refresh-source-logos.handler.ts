import { ensureError, type NoticeSource } from '@pintell/contracts';
import { acceptLogo, ObjectStore, sourceLogoKey } from '@pintell/documents/storage';
import type { JobPayload } from '@pintell/jobs';
import {
  BANK_IDENTITIES,
  type BankIdentity,
  expectUpstreamFailure,
  type FetchedLogo,
  RESPONSE_CAPS,
} from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { SourceLogoStore } from './source-logo-store.js';
import { Upstreams } from './upstreams.js';

type Outcome =
  | { readonly ok: true; readonly changed: boolean; readonly located: 'page' | 'fallback' }
  | { readonly ok: false; readonly error: string };

/**
 * Each bank's logo, read from its own site where its adapter says it lives,
 * checked by its bytes (an SVG rewritten safe), and stored under our own key.
 * A bank that fails keeps its last good logo; the others are unaffected.
 */
@Injectable()
export class RefreshSourceLogosHandler {
  constructor(
    private readonly upstreams: Upstreams,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'putContent'>,
    private readonly store: SourceLogoStore,
    private readonly clock: Clock,
  ) {}

  async handle(
    _payload: JobPayload<'refresh-source-logos'>,
    context: JobContext,
  ): Promise<JobResult> {
    const changed: NoticeSource[] = [];
    const unchanged: NoticeSource[] = [];
    const fromFallback: NoticeSource[] = [];
    const failed: string[] = [];
    for (const identity of Object.values(BANK_IDENTITIES)) {
      const outcome = await this.refresh(identity, context.signal);
      if (!outcome.ok) {
        failed.push(`${identity.source}: ${outcome.error}`);
        context.log.warn({ source: identity.source, error: outcome.error }, 'bank logo not stored');
        continue;
      }
      (outcome.changed ? changed : unchanged).push(identity.source);
      if (outcome.located === 'fallback') {
        fromFallback.push(identity.source);
      }
    }
    return { changed, unchanged, fromFallback, failed };
  }

  private async refresh(identity: BankIdentity, signal: AbortSignal): Promise<Outcome> {
    const now = this.clock.now();
    let fetched: FetchedLogo;
    try {
      fetched = await this.upstreams.logos.fetch(identity, signal);
    } catch (caught) {
      return this.fail(identity.source, expectUpstreamFailure(ensureError(caught)).message, now);
    }
    const check = acceptLogo(fetched.file.bytes, {
      maxBytes: RESPONSE_CAPS.logo,
      backdrop: identity.logo.backdrop,
    });
    if (!check.ok) {
      return this.fail(identity.source, `${fetched.file.url}: ${check.reason}`, now);
    }
    const { logo } = check;
    const object = await this.objects.putContent(logo.bytes, {
      suffix: logo.suffix,
      contentType: logo.contentType,
      keyFor: (sha256, suffix) => sourceLogoKey(identity.source, sha256, suffix),
    });
    await this.store.save(
      {
        source: identity.source,
        storageKey: object.key,
        contentType: logo.contentType,
        byteSize: object.size,
        sha256: object.sha256,
        originUrl: fetched.file.url,
        located: fetched.located,
        problem: fetched.problem,
      },
      now,
    );
    return { ok: true, changed: object.created, located: fetched.located };
  }

  private async fail(source: NoticeSource, error: string, at: Date): Promise<Outcome> {
    await this.store.recordFailure(source, error, at);
    return { ok: false, error };
  }
}
