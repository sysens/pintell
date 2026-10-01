import { type JsonObject, type Notification, notificationSchema } from '@pintell/contracts';

export type NotificationKind = Notification['kind'];
export type NotificationData<K extends NotificationKind> = Extract<
  Notification,
  { kind: K }
>['data'];

/**
 * A notification row's `type` and `payload`, validated against the HTTP
 * contract before it is stored.
 *
 * Runtime contract with the API: `notifications.type` holds the contract's
 * `kind` (`saved_search_match`, `deadline_reminder`, `document_failed`, …) and
 * `payload` holds exactly its `data`, so the API serves a row as
 * `{ id, kind: type, data: payload, readAt, createdAt }` with no mapping — and
 * a row the client could not render can never be written.
 */
export function notificationRow<K extends NotificationKind>(
  kind: K,
  data: NotificationData<K>,
  now: Date,
): { readonly type: K; readonly payload: JsonObject } {
  const parsed = notificationSchema.safeParse({
    id: 'unsaved',
    kind,
    data,
    readAt: null,
    createdAt: now.toISOString(),
  });
  if (!parsed.success) {
    throw new TypeError(`Invalid ${kind} notification: ${parsed.error.message}`);
  }
  return { type: kind, payload: parsed.data.data };
}
