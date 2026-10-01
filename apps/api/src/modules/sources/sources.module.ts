import { Module } from '@nestjs/common';

import { SourceLogosRepository } from './source-logos.repository.js';
import { SourceLogosService } from './source-logos.service.js';
import { SourcesController } from './sources.controller.js';

@Module({
  controllers: [SourcesController],
  providers: [SourceLogosRepository, SourceLogosService],
})
export class SourcesModule {}
