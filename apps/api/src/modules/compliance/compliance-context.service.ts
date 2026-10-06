import { Injectable } from '@nestjs/common';
import type { Declaration } from '@pintell/contracts';
import type { ComplianceDocumentRules, FxRates } from '@pintell/domain/compliance';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError, notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../console/shared/console-settings.js';
import { FxRatesService } from './fx-rates.service.js';
import { type NoticeFacts, RequirementsRepository } from './requirements.repository.js';
import { type SimilarRecords, SimilarityRepository } from './similarity.repository.js';
import { type StoredDeclaration, type VendorFacts, VendorRepository } from './vendor.repository.js';
import { type VisibleSelection, visibleRequirements } from './visible-requirements.js';

/** Everything one assessment of one notice by one organization reads. */
export interface ComplianceContext {
  readonly notice: NoticeFacts;
  readonly visible: VisibleSelection;
  readonly vendor: VendorFacts;
  readonly fx: FxRates;
  readonly declarations: readonly StoredDeclaration[];
  /** The organization's AI similarity "yes" answers, by criterion. */
  readonly similar: SimilarRecords;
}

/**
 * The organization's answers keyed by the row ids the engine reads. Answers
 * are stored per criterion, so an answer given before a re-read reaches the
 * row that now carries the criterion.
 */
export function declarationMap(
  declarations: readonly StoredDeclaration[],
  rows: readonly { readonly id: string; readonly criterionId: string }[],
): ReadonlyMap<string, Declaration> {
  const byCriterion = new Map(declarations.map((entry) => [entry.criterionId, entry.answer]));
  const byRow = new Map<string, Declaration>();
  for (const row of rows) {
    const answer = byCriterion.get(row.criterionId);
    if (answer !== undefined) {
      byRow.set(row.id, answer);
    }
  }
  return byRow;
}

/**
 * Loads a notice's visible requirements, the organization's profile and
 * declarations, and the exchange rates — each scoped to the organization:
 * private-upload rows of other organizations never enter an assessment. Rows
 * are selected by the operator's document rules (`RFP_IN_TOR_COMPLIANCE`),
 * exactly as the worker selects them for the cached scores.
 */
@Injectable()
export class ComplianceContextService {
  constructor(
    private readonly requirements: RequirementsRepository,
    private readonly vendors: VendorRepository,
    private readonly fx: FxRatesService,
    private readonly similarity: SimilarityRepository,
    @InjectConsoleSettings()
    private readonly settings: Pick<ConsoleSettings, 'rfpInTorCompliance'>,
    @InjectPinoLogger(ComplianceContextService.name) private readonly logger: LogSink,
  ) {}

  /** Whether an RFP section reads as part of the ToR, as the operator set it. */
  rules(): ComplianceDocumentRules {
    return { rfpInTor: this.settings.rfpInTorCompliance };
  }

  async notice(noticeId: string): Promise<NoticeFacts> {
    const notice = await this.requirements.notice(noticeId);
    if (notice === null) {
      throw notFound();
    }
    return notice;
  }

  async vendor(organizationId: string): Promise<VendorFacts> {
    const vendor = await this.vendors.facts(organizationId);
    if (vendor === null) {
      throw new AppError('organization_required', 403);
    }
    if (vendor.invalidCapability) {
      this.logger.warn(
        { organizationId },
        'stored vendor capability no longer parses; assessing it as empty',
      );
    }
    return vendor;
  }

  async load(noticeId: string, organizationId: string): Promise<ComplianceContext> {
    const notice = await this.notice(noticeId);
    const [stored, vendor, fx] = await Promise.all([
      this.requirements.requirements(noticeId, organizationId),
      this.vendor(organizationId),
      this.fx.current(),
    ]);
    const visible = visibleRequirements(stored, this.rules());
    const criterionIds = visible.rows.map((row) => row.criterionId);
    const [declarations, similar] = await Promise.all([
      this.vendors.declarations(organizationId, criterionIds),
      this.similarity.similar(organizationId, criterionIds),
    ]);
    return { notice, visible, vendor, fx, declarations, similar };
  }

  /** The answers again, after a write, without reloading everything else. */
  reloadDeclarations(context: ComplianceContext): Promise<StoredDeclaration[]> {
    return this.vendors.declarations(
      context.vendor.organizationId,
      context.visible.rows.map((row) => row.criterionId),
    );
  }
}
