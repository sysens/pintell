import { Module } from '@nestjs/common';

import { CatalogModule } from '../catalog/catalog.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { DocumentsController, TenderDocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { DocumentStatesRepository } from './document-states.repository.js';
import { MirroredBytes } from './mirrored-bytes.js';
import { UploadsRepository } from './uploads.repository.js';
import { UploadsService } from './uploads.service.js';

@Module({
  imports: [CatalogModule, ProjectsModule],
  controllers: [TenderDocumentsController, DocumentsController],
  providers: [
    DocumentStatesRepository,
    UploadsRepository,
    DocumentsService,
    UploadsService,
    MirroredBytes,
  ],
})
export class DocumentsModule {}
