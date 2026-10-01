import { describe, expect, it } from 'vitest';

import { CONSOLE_ROUTES } from '../routes/console.js';
import {
  consoleExtractionRunSchema,
  consoleNoticeAwardSchema,
  consoleTeamLeadSchema,
} from './explorer-records.js';
import { consoleVendorProfileSchema } from './organizations.js';

const award = {
  awardDate: '2026-08-01',
  contractDuration: '12 months',
  currency: 'Kyrgyzstan Som',
  bidOpeningPrice: null,
  evaluatedPrice: 1_200_000,
  contractPrice: 1_150_000,
  supplierName: 'Acme LLC',
  supplierCountry: 'Kyrgyz Republic',
  supplierWebsite: 'https://acme.example',
  supplierWebsiteSource: 'gemini',
  supplierWebsiteCheckedAt: '2026-08-02T00:00:00.000Z',
  isAnonymous: false,
  parserVersion: 4,
  parsedAt: '2026-08-02T00:00:00.000Z',
  bidders: [
    {
      role: 'awarded',
      position: 0,
      name: 'Acme LLC',
      reference: '851176',
      address: null,
      country: 'Kyrgyz Republic',
      price: 1_150_000,
      currency: 'Kyrgyzstan Som',
      rejectionReason: null,
      jvMembers: [],
    },
  ],
};

describe('explorer records', () => {
  it('keeps a currency printed by name, as stored', () => {
    expect(consoleNoticeAwardSchema.parse(award).currency).toBe('Kyrgyzstan Som');
  });

  it('rejects a scraped website that is not http(s)', () => {
    expect(
      consoleNoticeAwardSchema.safeParse({ ...award, supplierWebsite: 'javascript:alert(1)' })
        .success,
    ).toBe(false);
  });

  it('accepts a rule-only run that has not finished', () => {
    const run = consoleExtractionRunSchema.parse({
      id: 'b1f4c6d2-0000-4000-8000-000000000001',
      layers: ['L1'],
      status: 'running',
      model: null,
      promptVersion: null,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0,
      durationMs: null,
      error: null,
      documentId: null,
      ownerOrganizationId: null,
      requirements: 0,
      expertPositions: 0,
      startedAt: '2026-09-24T10:00:00.000Z',
      finishedAt: null,
    });
    expect(run.finishedAt).toBeNull();
  });

  it('only knows pattern and verified e-mail sources', () => {
    const lead = {
      slug: 'jane-doe',
      name: 'Jane Doe',
      title: null,
      unit: null,
      dutyStation: null,
      email: 'jdoe@worldbank.org',
      emailSource: 'pattern',
      emailConfidence: 0.6,
      profileUrl: null,
      bankPageUrl: null,
      bankPageCheckedAt: null,
      enrichedAt: null,
    };
    expect(consoleTeamLeadSchema.safeParse(lead).success).toBe(true);
    expect(consoleTeamLeadSchema.safeParse({ ...lead, emailSource: 'guessed' }).success).toBe(
      false,
    );
  });

  it('reads a never-saved vendor profile as nothing declared', () => {
    const profile = consoleVendorProfileSchema.parse({
      organizationId: 'org_acme',
      kind: null,
      country: null,
      sectors: [],
      countries: [],
      capability: { scalars: {}, collections: {} },
      consentedAt: null,
      createdAt: null,
      updatedAt: null,
      updatedBy: null,
    });
    expect(profile.capability).toEqual({ scalars: {}, collections: {} });
  });

  it('builds the new record routes under the resource they describe', () => {
    expect(CONSOLE_ROUTES.explorer.noticeRuns('ADB-CSRN 1')).toBe(
      '/v1/console/explorer/notices/ADB-CSRN%201/runs',
    );
    expect(CONSOLE_ROUTES.organizations.profile('org_acme')).toBe(
      '/v1/console/organizations/org_acme/profile',
    );
  });
});
