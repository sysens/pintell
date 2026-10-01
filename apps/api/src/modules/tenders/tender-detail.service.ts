import { Inject, Injectable } from '@nestjs/common';
import {
  type TenderDetail,
  type TenderFull,
  type TenderPreview,
  tenderPreviewSchema,
} from '@pintell/contracts';

import type { Principal } from '../../common/auth/principal.js';
import { notFound } from '../../common/errors/app-error.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { AwardsService } from '../awards/awards.service.js';
import { withCurrentStage } from '../catalog/notice-list.js';
import { ProjectsService } from '../projects/projects.service.js';
import { TenderDetailRepository } from './tender-detail.repository.js';
import {
  type TenderFullCore,
  tenderFullCoreSchema,
  toComplianceSummary,
  toDocumentsSummary,
  toTenderFullCore,
  toTenderPreview,
} from './tender-detail.mapper.js';

/** The preview is what the edge serves anonymous traffic; Redis keeps it as long. */
const PREVIEW_TTL_SECONDS = 60;
/** The shared half of the full view (body, contacts, TOR, project, award). */
const FULL_CORE_TTL_SECONDS = 300;
const TAGS = [CACHE_TAGS.tenders] as const;

/**
 * `GET /v1/tenders/:id` (L-57). Anonymous callers and members of an
 * organization that is not confirmed get the preview; a member whose
 * organization may use the product (`organization#use_product`, asked of
 * Permify here because the route itself admits everyone) gets the full view.
 * A Permify outage is a 503, never a silent downgrade or upgrade.
 */
@Injectable()
export class TenderDetailService {
  constructor(
    private readonly details: TenderDetailRepository,
    private readonly projects: ProjectsService,
    private readonly awards: AwardsService,
    @Inject(PermissionsService) private readonly permissions: Pick<PermissionsService, 'check'>,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  async detail(noticeId: string, principal: Principal | null): Promise<TenderDetail> {
    const now = new Date();
    const organizationId = await this.productOrganization(principal);
    if (organizationId === null) {
      return withCurrentStage(await this.preview(noticeId, now), now);
    }
    return withCurrentStage(await this.full(noticeId, organizationId, now), now);
  }

  /** The caller's organization when it may use the product, otherwise null. */
  private async productOrganization(principal: Principal | null): Promise<string | null> {
    const organizationId = principal?.organizationId ?? null;
    if (principal === null || organizationId === null) {
      return null;
    }
    const allowed = await this.permissions.check({
      entity: { type: 'organization', id: organizationId },
      permission: 'use_product',
      subject: { type: 'user', id: principal.userId },
    });
    return allowed ? organizationId : null;
  }

  private preview(noticeId: string, now: Date): Promise<TenderPreview> {
    return this.cache.getOrLoad(
      {
        namespace: 'tenders:preview',
        key: noticeId,
        ttlSeconds: PREVIEW_TTL_SECONDS,
        tags: TAGS,
        schema: tenderPreviewSchema,
      },
      async () => {
        const row = await this.details.find(noticeId);
        if (row === null) {
          throw notFound();
        }
        return toTenderPreview(row, now);
      },
    );
  }

  private async full(noticeId: string, organizationId: string, now: Date): Promise<TenderFull> {
    const core = await this.cache.getOrLoad(
      {
        namespace: 'tenders:detail',
        key: noticeId,
        ttlSeconds: FULL_CORE_TTL_SECONDS,
        tags: TAGS,
        schema: tenderFullCoreSchema,
      },
      () => this.loadCore(noticeId, now),
    );
    const [documents, compliance] = await Promise.all([
      this.details.documentCounts(noticeId, organizationId),
      this.details.complianceCounts(noticeId, organizationId),
    ]);
    return {
      ...core,
      documents: toDocumentsSummary(documents, core.project?.documentsCount ?? 0),
      compliance: toComplianceSummary(compliance),
    };
  }

  private async loadCore(noticeId: string, now: Date): Promise<TenderFullCore> {
    const row = await this.details.find(noticeId);
    if (row === null) {
      throw notFound();
    }
    // The award block is a primary-key lookup: asked of every notice rather
    // than trusting the notice type, so a parsed award is never hidden.
    const [project, award] = await Promise.all([
      row.projectId === null ? null : this.projects.context(row.projectId),
      this.awards.awardBlock(noticeId),
    ]);
    return toTenderFullCore(row, now, project, award);
  }
}
