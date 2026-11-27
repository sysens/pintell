import type { DocumentKind, ExtractionProgress, VendorCapability } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { datedFxRates, type FxRates } from '@pintell/domain/compliance';

import { silentLog } from '../../../common/logging/log-sink.js';
import { PassthroughCache, STUB_DATABASE, stubTransaction } from '../../member/testing/stubs.js';
import { ComplianceContextService } from '../compliance-context.service.js';
import { FxRatesService } from '../fx-rates.service.js';
import {
  type NoticeFacts,
  RequirementsRepository,
  type StoredRequirement,
} from '../requirements.repository.js';
import {
  type ComplianceScoreRow,
  type MatchScoreRow,
  ScoresRepository,
} from '../scores.repository.js';
import {
  type StoredCriterion,
  type StoredListItem,
  type StoredSummary,
  SummaryRepository,
} from '../summary.repository.js';
import {
  type DeclarationChange,
  type StoredDeclaration,
  type VendorFacts,
  VendorRepository,
} from '../vendor.repository.js';
import {
  NO_SIMILAR_RECORDS,
  type SimilarRecords,
  SimilarityRepository,
} from '../similarity.repository.js';

export const NOTICE: NoticeFacts = {
  id: 'OP00001',
  title: 'Design and supervision of irrigation works',
  category: 'consulting',
  subcategory: null,
  audience: null,
  country: 'Uzbekistan',
  countries: ['Uzbekistan'],
  estimatedValue: '2000000.00',
  currency: 'USD',
  hasBody: true,
  torInForm: false,
  publishedOn: '2026-09-01',
  source: 'worldbank',
  deadlineAt: new Date('2099-01-01T00:00:00Z'),
  tenderRules: null,
};

export function requirement(overrides: Partial<StoredRequirement> = {}): StoredRequirement {
  const id = overrides.id ?? '11111111-1111-4111-8111-111111111111';
  return {
    id,
    // One criterion per row unless a test says otherwise, as rows of legacy data carry.
    criterionId: `criterion-${id}`,
    key: 'annual_turnover_avg',
    label: 'Average annual turnover',
    labelUz: "O'rtacha yillik aylanma",
    labelRu: 'Среднегодовой оборот',
    expression: {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: { amount: 1_000_000, currency: 'USD' },
      label: 'Average annual turnover',
    },
    appliesTo: 'single',
    isMandatory: true,
    importance: 'high',
    confidence: 0.9,
    tier: 'minimum',
    ambiguityFlags: [],
    reviewStatus: 'not_required',
    layer: 'L2',
    grounding: 'verified',
    evidenceQuote: 'minimum average annual turnover of USD 1,000,000',
    sourceDocumentId: null,
    sourceKind: null,
    scanCheck: null,
    ownerOrganizationId: null,
    runCreatedAt: new Date('2026-09-01T00:00:00Z'),
    ...overrides,
  };
}

export function vendor(
  capability: VendorCapability,
  overrides: Partial<VendorFacts> = {},
): VendorFacts {
  return {
    organizationId: 'org_1',
    name: 'Acme Consulting',
    kind: 'firm',
    capability,
    invalidCapability: false,
    sectors: ['consulting'],
    countries: ['Uzbekistan'],
    profileUpdatedAt: new Date('2026-08-01T00:00:00Z'),
    screening: null,
    ...overrides,
  };
}

export class FakeRequirements extends RequirementsRepository {
  rows: StoredRequirement[] = [];
  notices = new Map<string, NoticeFacts>([[NOTICE.id, NOTICE]]);
  /** Which organization each read was scoped to. */
  readonly scopedTo: string[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override notice(noticeId: string): Promise<NoticeFacts | null> {
    return Promise.resolve(this.notices.get(noticeId) ?? null);
  }

  override requirements(_noticeId: string, organizationId: string): Promise<StoredRequirement[]> {
    this.scopedTo.push(organizationId);
    // Mirrors the SQL scope: public rows and this organization's own.
    return Promise.resolve(
      this.rows.filter(
        (row) => row.ownerOrganizationId === null || row.ownerOrganizationId === organizationId,
      ),
    );
  }

  override extraction(): Promise<ExtractionProgress> {
    return Promise.resolve({
      state: 'done',
      layers: ['L1', 'L2'],
      lastRunAt: '2026-09-01T00:00:00.000Z',
    });
  }

  override canExtract(): Promise<boolean> {
    return Promise.resolve(true);
  }

  heldKinds: DocumentKind[] = [];

  override readableKinds(): Promise<DocumentKind[]> {
    return Promise.resolve([...this.heldKinds]);
  }
}

export class FakeVendors extends VendorRepository {
  stored: VendorFacts | null = null;
  answers = new Map<string, StoredDeclaration>();
  readonly writes: DeclarationChange[][] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return stubTransaction(work);
  }

  override facts(): Promise<VendorFacts | null> {
    return Promise.resolve(this.stored);
  }

  /** Answers by criterion id, as the table keys them. */
  override declarations(
    _organizationId: string,
    criterionIds: readonly string[],
  ): Promise<StoredDeclaration[]> {
    return Promise.resolve(
      [...this.answers.values()].filter((answer) => criterionIds.includes(answer.criterionId)),
    );
  }

  override saveDeclarations(
    _organizationId: string,
    _noticeId: string,
    _userId: string,
    changes: readonly DeclarationChange[],
  ): Promise<void> {
    this.writes.push([...changes]);
    for (const change of changes) {
      if (change.answer === null) {
        this.answers.delete(change.criterionId);
      } else {
        this.answers.set(change.criterionId, {
          criterionId: change.criterionId,
          answer: change.answer,
          updatedAt: new Date('2026-09-20T00:00:00Z'),
        });
      }
    }
    return Promise.resolve();
  }
}

export class FakeScores extends ScoresRepository {
  readonly compliance: (ComplianceScoreRow | null)[] = [];
  readonly matches: MatchScoreRow[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override saveCompliance(_o: string, _n: string, row: ComplianceScoreRow | null): Promise<void> {
    this.compliance.push(row);
    return Promise.resolve();
  }

  override saveMatch(_o: string, _n: string, row: MatchScoreRow): Promise<void> {
    this.matches.push(row);
    return Promise.resolve();
  }
}

export class FakeSummaries extends SummaryRepository {
  constructor() {
    super(STUB_DATABASE);
  }

  override summary(): Promise<StoredSummary | null> {
    return Promise.resolve(null);
  }

  override criteria(): Promise<StoredCriterion[]> {
    return Promise.resolve([]);
  }

  override documents(): Promise<StoredListItem[]> {
    return Promise.resolve([]);
  }
}

export class FixedFx extends FxRatesService {
  constructor(
    private readonly rates: FxRates = datedFxRates(
      { EUR: { unitsPerUsd: 0.9, date: '2026-09-20' } },
      new Date('2026-09-21T00:00:00Z'),
    ),
  ) {
    super(new FakeScores(), new PassthroughCache());
  }

  override current(): Promise<FxRates> {
    return Promise.resolve(this.rates);
  }
}

/** No similarity judgements unless a test sets some. */
export class FakeSimilarity extends SimilarityRepository {
  similarRecords: SimilarRecords = NO_SIMILAR_RECORDS;
  constructor() {
    super(STUB_DATABASE);
  }
  override similar(): Promise<SimilarRecords> {
    return Promise.resolve(this.similarRecords);
  }
}

export function contextService(
  requirements: FakeRequirements,
  vendors: FakeVendors,
  rfpInTorCompliance = true,
) {
  return new ComplianceContextService(
    requirements,
    vendors,
    new FixedFx(),
    new FakeSimilarity(),
    { rfpInTorCompliance },
    silentLog,
  );
}
