import {
  recommendationItemSchema,
  searchResponseSchema,
  searchSourceSchema,
} from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import { silentLog } from '../../common/logging/log-sink.js';
import { FakeRetriever, hit } from '../chat/testing/chat-fakes.js';
import { STUB_DATABASE } from '../member/testing/stubs.js';
import { loadModelConfig } from '../models/model-config.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { type NoticeListRow, toTenderListItem } from '../catalog/notice-list.js';
import { noticeSourceUrl } from '../catalog/source-urls.js';
import { SearchService } from './search.service.js';
import {
  type ChunkRow,
  SearchSourceRepository,
  type SourceText,
} from './search-source.repository.js';

const CHUNK = '99999999-9999-4999-8999-999999999999';

class FakeSources extends SearchSourceRepository {
  chunks = new Map<string, ChunkRow>();
  readonly scopes: string[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override chunk(chunkId: string, organizationId: string): Promise<ChunkRow | null> {
    this.scopes.push(organizationId);
    return Promise.resolve(this.chunks.get(chunkId) ?? null);
  }

  override noticeBody(): Promise<SourceText | null> {
    return Promise.resolve({
      title: 'Irrigation design',
      text: '<p>Bid security: USD 10,000.</p><p>Deadline 1 October.</p>',
      html: true,
    });
  }
}

describe('search', () => {
  let retriever: FakeRetriever;
  let sources: FakeSources;
  let service: SearchService;

  beforeEach(() => {
    retriever = new FakeRetriever();
    sources = new FakeSources();
    service = new SearchService(
      retriever,
      new ModelRuntime(loadModelConfig({}), null, null),
      sources,
      silentLog,
    );
  });

  it('searches within the reader organization and reports a degraded mode', async () => {
    retriever.response = {
      ...retriever.response,
      hits: [hit(CHUNK, 'OP00001', 'Bid security: USD 10,000.')],
    };
    const response = searchResponseSchema.parse(
      await service.search('org_1', { query: 'bid security', noticeId: 'OP00001', limit: 5 }),
    );
    expect(response.retrieval).toBe('lexical');
    expect(response.degradedReason).toBe('embeddings_unavailable');
    expect(response.results[0]?.citation).toMatchObject({ kind: 'text', chunkId: CHUNK });
    expect(retriever.inputs[0]?.filters).toEqual({ organizationId: 'org_1', noticeId: 'OP00001' });
    expect(retriever.inputs[0]?.queryEmbedding).toEqual({
      ok: false,
      failure: 'not_configured',
      error: null,
    });
  });

  it('narrows by consulting subcategory and by what a passage comes from', async () => {
    await service.search('org_1', {
      query: 'audit firm',
      category: 'consulting',
      subcategory: 'audit',
      sourceType: 'award',
      limit: 5,
    });
    expect(retriever.inputs[0]?.filters).toEqual({
      organizationId: 'org_1',
      category: 'consulting',
      subcategory: 'audit',
      sourceTypes: ['award'],
    });
  });

  it('opens a visible passage in its canonical source with the highlight inside it', async () => {
    sources.chunks.set(CHUNK, {
      id: CHUNK,
      sourceType: 'notice',
      noticeId: 'OP00001',
      documentId: null,
      charStart: 0,
      charEnd: 10_000,
    });
    const source = searchSourceSchema.parse(await service.source('org_1', CHUNK));
    expect(source.text).toContain('Bid security: USD 10,000.');
    expect(source.blocks.length).toBe(2);
    expect(source.highlight.end).toBe(source.text.length);
    expect(sources.scopes).toEqual(['org_1']);
  });

  it('answers not found for another organization private passage or a malformed id', async () => {
    await expect(service.source('org_1', CHUNK)).rejects.toMatchObject({ code: 'not_found' });
    await expect(service.source('org_1', 'nope')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('recommendation rows', () => {
  const row: NoticeListRow = {
    id: 'EBRD-12345',
    source: 'ebrd',
    funderName: null,
    provenance: 'feed',
    noticeType: 'Invitation for Bids',
    noticeStatus: 'Active',
    title: null,
    country: 'Uzbekistan',
    countries: ['Kazakhstan', 'Uzbekistan'],
    projectId: null,
    projectName: 'Water supply',
    bidReference: null,
    procurementMethodCode: null,
    procurementMethodName: null,
    category: 'construction',
    subcategory: 'engineering',
    audience: 'firm',
    kind: 'current',
    sectors: ['water_urban'],
    estimatedValue: '2500000.00',
    currency: 'EUR',
    budgetType: null,
    noticeDate: '2026-09-01',
    plannedOpeningDate: null,
    deadlineAt: new Date('2026-10-01T07:00:00Z'),
    deadlineDate: '2026-10-01',
    deadlineTimeRaw: '12:00',
    deadlineTimeZone: 'Asia/Tashkent',
    deadlinePrecision: 'exact',
    contactWebUrl: 'javascript:alert(1)',
    sourceUrl: null,
    regionLabel: null,
    projectAmountUsd: '15000000.00',
    hasDocuments: true,
  };

  it('maps a notice to the list contract, primary country first and only consulting subcategories', () => {
    const item = recommendationItemSchema.parse({
      ...toTenderListItem(row, new Date('2026-09-24T00:00:00Z')),
      matchScore: 71,
      hardEligibilityPass: null,
    });
    expect(item.countries).toEqual(['Uzbekistan', 'Kazakhstan']);
    expect(item.subcategory).toBeNull();
    expect(item.stage).toBe('open');
    expect(item.title).toBe('Water supply');
    expect(item.budget).toEqual({ amount: 2_500_000, currency: 'EUR', type: null });
    expect(item.sectors).toEqual(['water_urban']);
    expect(item.deadline).toMatchObject({ localTime: '12:00', precision: 'exact' });
    expect(item.sourceUrl).toBe(
      'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=12345',
    );
  });

  it('never links a scraped non-http URL', () => {
    expect(noticeSourceUrl('adb', 'ADB-CSRN-1', 'javascript:alert(1)')).toMatch(
      /^https:\/\/selfservice\.adb\.org\//,
    );
  });
});
