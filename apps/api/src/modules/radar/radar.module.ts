import { Module } from '@nestjs/common';

import { CompanyRadarRepository } from './company-radar.repository.js';
import { CompanyRadarService } from './company-radar.service.js';
import {
  CompanyRadarController,
  ProjectRadarController,
  RadarController,
} from './radar.controller.js';
import { RadarRepository } from './radar.repository.js';
import { RadarService } from './radar.service.js';

@Module({
  controllers: [RadarController, ProjectRadarController, CompanyRadarController],
  providers: [RadarRepository, RadarService, CompanyRadarRepository, CompanyRadarService],
})
export class RadarModule {}
