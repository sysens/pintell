import { Module } from '@nestjs/common';

import { CompanyRadarRepository } from './company-radar.repository.js';
import { CompanyRadarService } from './company-radar.service.js';
import { NameScreeningService } from './name-screening.service.js';
import {
  CompanyRadarController,
  ProjectRadarController,
  RadarController,
} from './radar.controller.js';
import { RadarRepository } from './radar.repository.js';
import { RadarService } from './radar.service.js';

@Module({
  controllers: [RadarController, ProjectRadarController, CompanyRadarController],
  providers: [
    RadarRepository,
    RadarService,
    CompanyRadarRepository,
    CompanyRadarService,
    NameScreeningService,
  ],
  // The decision card and the tender chat read a notice's radar as its page does;
  // the partner screening screens names as the radar screens bidders.
  exports: [RadarService, NameScreeningService],
})
export class RadarModule {}
