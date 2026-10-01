import { Module } from '@nestjs/common';

import { NotificationsController, SavedSearchesController } from './alerts.controller.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';
import { SavedSearchesRepository } from './saved-searches.repository.js';
import { SavedSearchesService } from './saved-searches.service.js';

/** Saved searches with alert cadences, and in-app notifications (L-63). */
@Module({
  controllers: [SavedSearchesController, NotificationsController],
  providers: [
    SavedSearchesRepository,
    SavedSearchesService,
    NotificationsRepository,
    NotificationsService,
  ],
})
export class AlertsModule {}
