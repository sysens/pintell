import { Module } from '@nestjs/common';

import { ModelsModule } from '../models/models.module.js';
import { TorLetterController } from './tor-letter.controller.js';
import { TorLetterRepository } from './tor-letter.repository.js';
import { TorLetterService } from './tor-letter.service.js';

/** ToR request letter drafts (L-63). */
@Module({
  imports: [ModelsModule],
  controllers: [TorLetterController],
  providers: [TorLetterRepository, TorLetterService],
})
export class LettersModule {}
