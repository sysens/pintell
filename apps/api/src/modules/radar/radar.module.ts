import { Module } from '@nestjs/common';

import { RadarController } from './radar.controller.js';
import { RadarRepository } from './radar.repository.js';
import { RadarService } from './radar.service.js';

@Module({
  controllers: [RadarController],
  providers: [RadarRepository, RadarService],
})
export class RadarModule {}
