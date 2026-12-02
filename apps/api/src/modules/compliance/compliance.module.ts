import { Module } from '@nestjs/common';

import { ConsoleSettingsModule } from '../console/shared/console-settings.js';
import { ModelsModule } from '../models/models.module.js';
import { PartnersRepository } from '../organization/partners.repository.js';
import { RadarModule } from '../radar/radar.module.js';
import { AnalysisRepository } from './analysis.repository.js';
import { AnalysisService } from './analysis.service.js';
import { AssessmentService } from './assessment.service.js';
import { ComplianceController } from './compliance.controller.js';
import { ComplianceContextService } from './compliance-context.service.js';
import { FxRatesService } from './fx-rates.service.js';
import { JvSimulationController } from './jv-simulation.controller.js';
import { JvSimulationService } from './jv-simulation.service.js';
import { KeyLabelsRepository } from './key-labels.repository.js';
import { MatchService } from './match.service.js';
import { RequirementsRepository } from './requirements.repository.js';
import { RequirementsService } from './requirements.service.js';
import { ScoresRepository } from './scores.repository.js';
import { SimilarityController } from './similarity.controller.js';
import { SimilarityRepository } from './similarity.repository.js';
import { SimilarityService } from './similarity.service.js';
import { SummaryRepository } from './summary.repository.js';
import { VendorRepository } from './vendor.repository.js';

/** Requirements, summary, analysis, assessment, declarations and match of one tender (L-24..L-32). */
@Module({
  imports: [ConsoleSettingsModule, ModelsModule, RadarModule],
  controllers: [ComplianceController, JvSimulationController, SimilarityController],
  providers: [
    RequirementsRepository,
    KeyLabelsRepository,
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
    PartnersRepository,
    JvSimulationService,
    SimilarityRepository,
    SimilarityService,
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
