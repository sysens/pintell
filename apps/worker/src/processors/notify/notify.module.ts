import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { ContactRequestHandler } from './contact-request.handler.js';
import {
  DeadlineReminderHandler,
  DrizzleReminderStore,
  ReminderStore,
} from './deadline-reminder.handler.js';
import {
  DrizzleOrganizationStore,
  OperatorNewOrganizationHandler,
  OrganizationStore,
} from './operator-new-organization.handler.js';
import {
  DrizzleFreshnessStore,
  FreshnessStore,
  ProfileFreshnessHandler,
} from './profile-freshness.handler.js';
import { SavedSearchDigestHandler } from './saved-search-digest.handler.js';
import { DrizzleSavedSearchStore, SavedSearchStore } from './saved-search-store.js';

@Injectable()
export class NotifyProcessor implements QueueProcessor {
  readonly queue = 'notify';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    operators: OperatorNewOrganizationHandler,
    contact: ContactRequestHandler,
    digests: SavedSearchDigestHandler,
    reminders: DeadlineReminderHandler,
    freshness: ProfileFreshnessHandler,
  ) {
    this.handlers = queueProcessor('notify', {
      'operator-new-organization': (payload, context) => operators.handle(payload, context),
      'contact-request': (payload, context) => contact.handle(payload, context),
      'saved-search-digest': (payload, context) => digests.handle(payload, context),
      'deadline-reminder': () => reminders.handle(),
      'profile-freshness': () => freshness.handle(),
    }).handlers;
  }
}

/** Operator notices, contact-form messages, saved-search alerts, deadline and profile reminders (L-42, L-63, M3 §2). */
@Module({
  providers: [
    { provide: OrganizationStore, useClass: DrizzleOrganizationStore },
    { provide: SavedSearchStore, useClass: DrizzleSavedSearchStore },
    { provide: ReminderStore, useClass: DrizzleReminderStore },
    { provide: FreshnessStore, useClass: DrizzleFreshnessStore },
    OperatorNewOrganizationHandler,
    ContactRequestHandler,
    SavedSearchDigestHandler,
    DeadlineReminderHandler,
    ProfileFreshnessHandler,
    NotifyProcessor,
    { provide: queueProcessorToken('notify'), useExisting: NotifyProcessor },
  ],
})
export class NotifyModule {}
