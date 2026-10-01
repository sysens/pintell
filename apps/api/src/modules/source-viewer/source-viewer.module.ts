import { Module } from '@nestjs/common';

import { ConsoleSettingsModule } from '../console/shared/console-settings.js';
import { SourceViewerController } from './source-viewer.controller.js';
import { SourceViewerRepository } from './source-viewer.repository.js';
import { SourceViewerService } from './source-viewer.service.js';

@Module({
  imports: [ConsoleSettingsModule],
  controllers: [SourceViewerController],
  providers: [SourceViewerRepository, SourceViewerService],
})
export class SourceViewerModule {}
