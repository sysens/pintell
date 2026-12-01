import { Module } from '@nestjs/common';

import { AccessController, AuditController } from './access/access.controller.js';
import { AccountBans, ClerkAccountBans } from './access/account-bans.js';
import { AuditLogRepository } from './access/audit-log.repository.js';
import { AuditLogService } from './access/audit-log.service.js';
import { ConsoleUserAdminService } from './access/console-user-admin.service.js';
import { ConsoleUsersRepository } from './access/console-users.repository.js';
import { ConsoleUsersService } from './access/console-users.service.js';
import { RolesRepository } from './access/roles.repository.js';
import { RolesService } from './access/roles.service.js';
import {
  DocumentsController,
  ExplorerController,
  NoticesController,
} from './content/content.controller.js';
import { ExplorerRepository } from './content/explorer.repository.js';
import { ExplorerService } from './content/explorer.service.js';
import { NoticesRepository } from './content/notices.repository.js';
import { NoticesService } from './content/notices.service.js';
import { DocumentStatesRepository } from '../documents/document-states.repository.js';
import { ConsoleUploadsRepository } from './notice-entry/console-uploads.repository.js';
import {
  ConsoleUploadsCleaner,
  ConsoleUploadsService,
} from './notice-entry/console-uploads.service.js';
import { ManualNoticeFollowUps } from './notice-entry/manual-notice-follow-ups.js';
import { ManualNoticeReadsService } from './notice-entry/manual-notice-reads.service.js';
import { ManualNoticesController } from './notice-entry/manual-notices.controller.js';
import { ManualNoticesRepository } from './notice-entry/manual-notices.repository.js';
import { ManualNoticesService } from './notice-entry/manual-notices.service.js';
import { NoticeDuplicatesRepository } from './notice-entry/notice-duplicates.repository.js';
import { ExpertCategoriesRepository } from './experts/expert-categories.repository.js';
import { ExpertCategoriesService } from './experts/expert-categories.service.js';
import { ExpertPhotos } from './experts/expert-photos.js';
import { ExpertProfileRepository } from './experts/expert-profile.repository.js';
import { ExpertWriterRepository } from './experts/expert-writer.repository.js';
import { ExpertsController } from './experts/experts.controller.js';
import { ExpertsQueryService } from './experts/experts-query.service.js';
import { ExpertsRepository } from './experts/experts.repository.js';
import { ExpertsService } from './experts/experts.service.js';
import { TermsRepository } from './experts/terms.repository.js';
import { TermsService } from './experts/terms.service.js';
import { ActionsService } from './ingestion/actions.service.js';
import { CoverageRepository } from './ingestion/coverage.repository.js';
import { IngestionController } from './ingestion/ingestion.controller.js';
import { IngestionRepository } from './ingestion/ingestion.repository.js';
import { MaintenanceController } from './ingestion/maintenance.controller.js';
import { MaintenanceService } from './ingestion/maintenance.service.js';
import { IngestionService } from './ingestion/ingestion.service.js';
import { JobStatusService } from './operations/job-status.service.js';
import { OperationsController } from './operations/operations.controller.js';
import { OverviewRepository } from './operations/overview.repository.js';
import { OverviewService } from './operations/overview.service.js';
import { QueuesService } from './operations/queues.service.js';
import { SystemService } from './operations/system.service.js';
import { OrganizationActivityRepository } from './organizations/organization-activity.repository.js';
import { OrganizationReviewService } from './organizations/organization-review.service.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { OrganizationsRepository } from './organizations/organizations.repository.js';
import { OrganizationsService } from './organizations/organizations.service.js';
import { QuotaPolicyService } from './organizations/quota-policy.service.js';
import { AiUsageRepository } from './pipeline/ai-usage.repository.js';
import { AiUsageService } from './pipeline/ai-usage.service.js';
import { ComplianceStatusRepository } from './pipeline/compliance-status.repository.js';
import { IndexActionsService } from './pipeline/index-actions.service.js';
import { IndexCoverageRepository } from './pipeline/index-coverage.repository.js';
import { PipelineController } from './pipeline/pipeline.controller.js';
import { PipelineStatusService } from './pipeline/pipeline-status.service.js';
import { RadarStatusRepository } from './pipeline/radar-status.repository.js';
import { RadarStatusService } from './pipeline/radar-status.service.js';
import { ExtractionHealthRepository } from './pipeline/extraction-health.repository.js';
import { CategoriesRepository } from './review/categories.repository.js';
import { CategoriesService } from './review/categories.service.js';
import { RequirementKeysRepository } from './review/requirement-keys.repository.js';
import { RequirementKeysService } from './review/requirement-keys.service.js';
import { RequirementsRepository } from './review/requirements.repository.js';
import { RequirementsService } from './review/requirements.service.js';
import { SummariesRepository } from './review/summaries.repository.js';
import { SummariesService } from './review/summaries.service.js';
import { ReviewController } from './review/review.controller.js';
import { ConsoleSettingsModule } from './shared/console-settings.js';

/**
 * The operator console API, `/v1/console/*` (L-13, L-43..L-55). Every route
 * is gated by its console module, access management by platform admin; every
 * mutation is audited. Global infrastructure (database, cache, queues, Permify,
 * storage, audit) is injected without importing its module.
 */
@Module({
  imports: [ConsoleSettingsModule],
  controllers: [
    OperationsController,
    PipelineController,
    IngestionController,
    MaintenanceController,
    OrganizationsController,
    ExplorerController,
    DocumentsController,
    // Before NoticesController: its routes sit under the same prefix.
    ManualNoticesController,
    NoticesController,
    ReviewController,
    AccessController,
    AuditController,
    ExpertsController,
  ],
  providers: [
    OverviewRepository,
    OverviewService,
    SystemService,
    QueuesService,
    JobStatusService,
    ComplianceStatusRepository,
    ExtractionHealthRepository,
    AiUsageRepository,
    AiUsageService,
    IndexCoverageRepository,
    PipelineStatusService,
    IndexActionsService,
    RadarStatusRepository,
    RadarStatusService,
    IngestionRepository,
    CoverageRepository,
    MaintenanceService,
    IngestionService,
    ActionsService,
    OrganizationsRepository,
    OrganizationActivityRepository,
    OrganizationsService,
    OrganizationReviewService,
    QuotaPolicyService,
    ExplorerRepository,
    ExplorerService,
    NoticesRepository,
    NoticesService,
    ManualNoticesRepository,
    NoticeDuplicatesRepository,
    ManualNoticeFollowUps,
    ManualNoticesService,
    ManualNoticeReadsService,
    ConsoleUploadsRepository,
    ConsoleUploadsCleaner,
    ConsoleUploadsService,
    DocumentStatesRepository,
    RequirementsRepository,
    RequirementsService,
    SummariesRepository,
    SummariesService,
    RequirementKeysRepository,
    RequirementKeysService,
    CategoriesRepository,
    CategoriesService,
    RolesRepository,
    RolesService,
    ConsoleUsersRepository,
    ConsoleUsersService,
    ConsoleUserAdminService,
    { provide: AccountBans, useClass: ClerkAccountBans },
    AuditLogRepository,
    AuditLogService,
    ExpertsRepository,
    ExpertProfileRepository,
    ExpertWriterRepository,
    ExpertPhotos,
    ExpertsQueryService,
    ExpertsService,
    ExpertCategoriesRepository,
    ExpertCategoriesService,
    TermsRepository,
    TermsService,
  ],
})
export class ConsoleModule {}
