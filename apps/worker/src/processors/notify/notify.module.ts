import { Injectable, Module } from '@nestjs/common';

import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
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
import { SavedSearchDigestHandler } from './saved-search-digest.handler.js';
import { DrizzleSavedSearchStore, SavedSearchStore } from './saved-search-store.js';

@Injectable()
export class NotifyProcessor implements QueueProcessor {
  readonly queue = 'notify';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    operators: OperatorNewOrganizationHandler,
    digests: SavedSearchDigestHandler,
    reminders: DeadlineReminderHandler,
  ) {
    this.handlers = queueProcessor('notify', {
      'operator-new-organization': (payload, context) => operators.handle(payload, context),
      'saved-search-digest': (payload, context) => digests.handle(payload, context),
      'deadline-reminder': () => reminders.handle(),
    }).handlers;
  }
}

/** Operator notices, saved-search alerts and deadline reminders (L-42, L-63). */
@Module({
  providers: [
    { provide: OrganizationStore, useClass: DrizzleOrganizationStore },
    { provide: SavedSearchStore, useClass: DrizzleSavedSearchStore },
    { provide: ReminderStore, useClass: DrizzleReminderStore },
    OperatorNewOrganizationHandler,
    SavedSearchDigestHandler,
    DeadlineReminderHandler,
    NotifyProcessor,
    { provide: queueProcessorToken('notify'), useExisting: NotifyProcessor },
  ],
})
export class NotifyModule {}
