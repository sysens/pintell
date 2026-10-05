import { Module } from '@nestjs/common';

import { ConsoleSettingsModule } from '../console/shared/console-settings.js';

import { AnalysisRepository } from './analysis.repository.js';
import { AnalysisService } from './analysis.service.js';
import { AssessmentService } from './assessment.service.js';
import { ComplianceController } from './compliance.controller.js';
import { ComplianceContextService } from './compliance-context.service.js';
import { FxRatesService } from './fx-rates.service.js';
import { MatchService } from './match.service.js';
import { RequirementsRepository } from './requirements.repository.js';
import { RequirementsService } from './requirements.service.js';
import { ScoresRepository } from './scores.repository.js';
import { SummaryRepository } from './summary.repository.js';
import { VendorRepository } from './vendor.repository.js';

/** Requirements, summary, analysis, assessment, declarations and match of one tender (L-24..L-32). */
@Module({
  imports: [ConsoleSettingsModule],
  controllers: [ComplianceController],
  providers: [
    RequirementsRepository,
    SummaryRepository,
    VendorRepository,
    ScoresRepository,
    FxRatesService,
    ComplianceContextService,
    RequirementsService,
    AssessmentService,
    MatchService,
    AnalysisRepository,
    AnalysisService,
  ],
  exports: [
    ComplianceContextService,
    FxRatesService,
    RequirementsRepository,
    VendorRepository,
    ScoresRepository,
  ],
})
export class ComplianceModule {}
