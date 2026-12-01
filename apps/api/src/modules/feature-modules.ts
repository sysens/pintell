import type { Type } from '@nestjs/common';

import { AlertsModule } from './alerts/alerts.module.js';
import { AwardsModule } from './awards/awards.module.js';
import { RadarModule } from './radar/radar.module.js';
import { ChatModule } from './chat/chat.module.js';
import { CompaniesModule } from './companies/companies.module.js';
import { ComplianceModule } from './compliance/compliance.module.js';
import { ConsoleModule } from './console/console.module.js';
import { ContactModule } from './contact/contact.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { ExpertsModule } from './experts/experts.module.js';
import { HealthModule } from './health/health.module.js';
import { LettersModule } from './letters/letters.module.js';
import { MeModule } from './me/me.module.js';
import { MirrorModule } from './mirror/mirror.module.js';
import { OrganizationModule } from './organization/organization.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { RecommendationsModule } from './recommendations/recommendations.module.js';
import { SearchModule } from './search/search.module.js';
import { SourceViewerModule } from './source-viewer/source-viewer.module.js';
import { SourcesModule } from './sources/sources.module.js';
import { TeamLeadsModule } from './team-leads/team-leads.module.js';
import { TendersModule } from './tenders/tenders.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';

/**
 * Every feature module the API serves. Add a module here (and nowhere else) to
 * expose it; AppModule imports this list after the infrastructure and the request
 * pipeline, so a feature module can inject any global service without importing
 * its module. See README.md, "Adding a feature module".
 */
export const FEATURE_MODULES: readonly Type[] = [
  HealthModule,
  WebhooksModule,
  MirrorModule,
  MeModule,
  OrganizationModule,
  ComplianceModule,
  RecommendationsModule,
  ExpertsModule,
  SearchModule,
  ChatModule,
  LettersModule,
  AlertsModule,
  TendersModule,
  AwardsModule,
  RadarModule,
  CompaniesModule,
  TeamLeadsModule,
  ProjectsModule,
  DocumentsModule,
  SourceViewerModule,
  SourcesModule,
  ContactModule,
  ConsoleModule,
];
