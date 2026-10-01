import { Test } from '@nestjs/testing';
import { type OpportunityDetails, tenderDetailSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { AwardsService } from '../awards/awards.service.js';
import { FakePermissions, listRow, passthroughCache } from '../catalog/testing/fixtures.js';
import { ProjectsService } from '../projects/projects.service.js';
import { TenderAuthoritiesService } from './tender-authorities.service.js';
import {
  type ComplianceCounts,
  type DocumentCounts,
  type NoticeDetailRow,
  TenderDetailRepository,
} from './tender-detail.repository.js';
import { TenderDetailService } from './tender-detail.service.js';
import { TenderInsightsService } from './tender-insights.service.js';
import { TenderListService } from './tender-list.service.js';
import { TendersController } from './tenders.controller.js';

const BODY =
  '<p>The detailed Terms of Reference (TOR) for the assignment can be found at the following link: ' +
  '<a href="https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp">here</a>.</p>' +
  '<p>Expressions of interest must be delivered to pmu@water.uz by 1 October 2026.</p>';

/** What an adapter stores for a notice whose bank publishes its forms (an ADB request for proposals). */
const OPPORTUNITY: OpportunityDetails = {
  submission: {
    contact: {
      name: 'A. Officer',
      role: 'Senior Economics Officer',
      organization: 'Asian Development Bank',
      address: null,
      phones: [],
      emails: ['officer@example.org'],
      ccEmails: [],
    },
    format: null,
    language: null,
    clarificationDeadline: '2026-09-23',
    proposalValidity: '2027-01-06',
  },
  costEstimate: null,
  evaluation: null,
  positions: [],
  applyChannel: {
    kind: 'portal',
    url: 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE',
    deepLink: false,
    reference: 'TA-6822 REG: Urban logistics',
  },
  engagementMonths: 10,
  contractType: 'Lump sum',
  eligibility: { openToNonMemberCountries: false, personnelCountries: null, nationalCountries: [] },
  terms: null,
};

function detailRow(opportunity: OpportunityDetails | null = OPPORTUNITY): NoticeDetailRow {
  return {
    ...listRow(),
    noticeLanguage: 'English',
    bodyHtml: BODY,
    updatedAt: new Date('2026-09-02T00:00:00.000Z'),
    lastSyncedAt: new Date('2026-09-24T07:00:00.000Z'),
    categorySource: 'rules',
    categoryConfidence: 0.92,
    categoryRationale: 'audit keywords',
    categoryUpdatedAt: new Date('2026-09-02T00:00:00.000Z'),
    contactName: 'Aziz Karimov',
    contactOrganization: 'Project Management Unit',
    contactEmail: 'aziz@water.uz',
    contactPhone: '+998 71 000 00 00',
    contactAddress: 'Tashkent',
    contactCountry: 'Uzbekistan',
    sectorLabels: ['Finance'],
    opportunity,
  };
}

class FakeDetails implements Pick<
  TenderDetailRepository,
  'find' | 'documentCounts' | 'complianceCounts'
> {
  readonly organizationsAsked: string[] = [];

  find(noticeId: string): Promise<NoticeDetailRow | null> {
    return Promise.resolve(noticeId === 'OP00460178' ? detailRow() : null);
  }

  documentCounts(_noticeId: string, organizationId: string): Promise<DocumentCounts> {
    this.organizationsAsked.push(organizationId);
    return Promise.resolve({ mirrored: 1, uploaded: 2, readable: 1 });
  }

  complianceCounts(): Promise<ComplianceCounts> {
    return Promise.resolve({ runStatus: 'ok', requirements: 7, expertPositions: 2 });
  }
}

async function setUp(grants: readonly string[] = []) {
  const details = new FakeDetails();
  const permissions = new FakePermissions(new Set(grants));
  const moduleRef = await Test.createTestingModule({
    controllers: [TendersController],
    providers: [
      TenderDetailService,
      { provide: TenderDetailRepository, useValue: details },
      { provide: ProjectsService, useValue: { context: () => Promise.resolve(null) } },
      { provide: AwardsService, useValue: { awardBlock: () => Promise.resolve(null) } },
      { provide: PermissionsService, useValue: permissions },
      { provide: CacheService, useValue: passthroughCache },
      { provide: TenderListService, useValue: {} },
      { provide: TenderInsightsService, useValue: {} },
      { provide: TenderAuthoritiesService, useValue: {} },
    ],
  }).compile();
  return { controller: moduleRef.get(TendersController), details, permissions };
}

const member = (organizationId: string | null): Principal => ({
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId,
  organizationRole: organizationId === null ? null : 'member',
});

describe('GET /v1/tenders/:id', () => {
  it('gives anonymous callers the preview, without asking Permify', async () => {
    const { controller, permissions } = await setUp();
    const detail = await controller.detail('OP00460178', null);
    expect(tenderDetailSchema.parse(detail)).toEqual(detail);
    expect(detail.access).toBe('preview');
    expect(detail).not.toHaveProperty('bodyHtml');
    expect(detail).not.toHaveProperty('contacts');
    expect(detail.excerpt).toContain('Terms of Reference');
    // Budget, sectors and kind are list facts: public. The forms' details are not.
    expect(detail).toMatchObject({
      kind: 'current',
      sectors: ['finance'],
      budget: { amount: 120_000, currency: 'USD', type: 'maximum' },
    });
    expect(detail).not.toHaveProperty('opportunity');
    expect(permissions.asked).toEqual([]);
  });

  it('gives a confirmed organization the full view with its own documents and compliance', async () => {
    const { controller, details, permissions } = await setUp([
      'organization:org_1#use_product@user_1',
    ]);
    const detail = await controller.detail('OP00460178', member('org_1'));
    expect(tenderDetailSchema.parse(detail)).toEqual(detail);
    if (detail.access !== 'full') {
      throw new Error('expected the full view');
    }
    expect(permissions.asked).toEqual(['organization:org_1#use_product@user_1']);
    expect(details.organizationsAsked).toEqual(['org_1']);
    expect(detail.contacts[0]?.tier).toBe('notice');
    expect(detail.tor).toMatchObject({ state: 'link' });
    expect(detail.documents).toEqual({
      projectDocuments: 0,
      mirrored: 1,
      readable: 1,
      uploadedByOrganization: 2,
      canExtract: true,
    });
    expect(detail.compliance).toEqual({ state: 'done', requirements: 7, expertPositions: 2 });
    expect(detail.classification.confidence).toBe(0.92);
    expect(detail.sectorLabels).toEqual(['Finance']);
    expect(detail.opportunity).toEqual(OPPORTUNITY);
  });

  it('withholds stored opportunity facts that no longer fit the contract', async () => {
    const { controller, details } = await setUp(['organization:org_1#use_product@user_1']);
    const stale = { ...OPPORTUNITY, engagementMonths: -3 };
    details.find = () => Promise.resolve(detailRow(stale));
    const detail = await controller.detail('OP00460178', member('org_1'));
    expect(detail.access === 'full' && detail.opportunity).toBeNull();
  });

  it('keeps an organization awaiting confirmation on the preview', async () => {
    const { controller, details } = await setUp();
    const detail = await controller.detail('OP00460178', member('org_pending'));
    expect(detail.access).toBe('preview');
    expect(details.organizationsAsked).toEqual([]);
  });

  it('gives a signed-in user without an organization the preview without a Permify call', async () => {
    const { controller, permissions } = await setUp();
    expect((await controller.detail('OP00460178', member(null))).access).toBe('preview');
    expect(permissions.asked).toEqual([]);
  });

  it('answers 404 for a notice that does not exist, whoever asks', async () => {
    const { controller } = await setUp(['organization:org_1#use_product@user_1']);
    for (const principal of [null, member('org_1')]) {
      await expect(controller.detail('OP404', principal)).rejects.toMatchObject({
        code: 'not_found',
        status: 404,
      });
    }
    await expect(controller.detail('OP404', null)).rejects.toBeInstanceOf(AppError);
  });
});
