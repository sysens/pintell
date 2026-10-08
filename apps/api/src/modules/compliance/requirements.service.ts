import { Injectable } from '@nestjs/common';
import type { Locale, TenderRequirements, TenderScopeSummary } from '@pintell/contracts';
import { isTermsDocument } from '@pintell/domain/compliance';

import { type ConsoleSettings, InjectConsoleSettings } from '../console/shared/console-settings.js';

import { ComplianceContextService } from './compliance-context.service.js';
import { KeyLabelsRepository } from './key-labels.repository.js';
import { subjectKeys, toRequirementRow } from './requirement-view.js';
import { RequirementsRepository } from './requirements.repository.js';
import { SummaryRepository } from './summary.repository.js';
import { toSummaryView } from './summary-view.js';
import { groupByKey, visibleRequirements } from './visible-requirements.js';

/**
 * `GET /v1/tenders/:id/requirements` and `/summary` (L-24..L-27, L-31): what
 * the tender demands, before any bidder is involved. Only verified,
 * unrejected rows are shown; everything withheld is counted in `excluded`.
 * Each row says whether it was read from the notice or the ToR, so the two
 * are shown apart, and `torSource` says where a ToR was read, if at all: a
 * document, or the bank's own form (ADB's ToR tab).
 */
@Injectable()
export class RequirementsService {
  constructor(
    private readonly contexts: ComplianceContextService,
    private readonly requirements: RequirementsRepository,
    private readonly summaries: SummaryRepository,
    private readonly keyLabels: KeyLabelsRepository,
    @InjectConsoleSettings()
    private readonly settings: Pick<ConsoleSettings, 'rfpInTorCompliance'>,
  ) {}

  async list(
    organizationId: string,
    noticeId: string,
    locale: Locale,
  ): Promise<TenderRequirements> {
    const notice = await this.contexts.notice(noticeId);
    const [rows, extraction, canExtract, held] = await Promise.all([
      this.requirements.requirements(noticeId, organizationId),
      this.requirements.extraction(noticeId, organizationId),
      this.requirements.canExtract(notice, organizationId),
      this.requirements.readableKinds(noticeId, organizationId),
    ]);
    const rules = { rfpInTor: this.settings.rfpInTorCompliance };
    // The assessment's own selection: a row from a document the rules leave
    // out (an RFP section with the switch off) is neither shown nor assessed.
    const visible = visibleRequirements(rows, rules);
    const labels = await this.keyLabels.labels(
      visible.rows.flatMap((row) => subjectKeys(row.expression)),
    );
    return {
      noticeId,
      extraction,
      groups: groupByKey(
        visible.rows.map((row) => toRequirementRow(row, organizationId, locale, labels)),
      ),
      excluded: visible.excluded,
      canExtract,
      torSource: held.some((kind) => isTermsDocument(kind, rules))
        ? 'document'
        : notice.torInForm
          ? 'form'
          : null,
      rfpInTor: rules.rfpInTor,
    };
  }

  async summary(organizationId: string, noticeId: string): Promise<TenderScopeSummary> {
    await this.contexts.notice(noticeId);
    const [extraction, summary, criteria, documents, formEvaluation] = await Promise.all([
      this.requirements.extraction(noticeId, organizationId),
      this.summaries.summary(noticeId),
      this.summaries.criteria(noticeId, organizationId),
      this.summaries.documents(noticeId, organizationId),
      this.summaries.formEvaluation(noticeId),
    ]);
    return toSummaryView({ noticeId, extraction, summary, criteria, documents, formEvaluation });
  }
}
