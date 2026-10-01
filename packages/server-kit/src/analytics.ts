import { PostHog } from 'posthog-node';

export type AnalyticsValue = string | number | boolean | null;
export type AnalyticsProperties = Readonly<Record<string, AnalyticsValue>>;

export interface AnalyticsEvent {
  /** The acting user (Clerk user id), or a stable system actor such as `system:worker`. */
  readonly distinctId: string;
  /** `snake_case` past tense: `organization_confirmed`, `upload_processed`. */
  readonly event: string;
  readonly properties?: AnalyticsProperties;
  /** Attributes the event to the vendor organization (PostHog group analytics). */
  readonly organizationId?: string;
}

/**
 * Server-side product analytics (organization lifecycle and similar server
 * events). Deliberately narrow: no feature flags or person profiles here.
 */
export interface Analytics {
  readonly enabled: boolean;
  capture(event: AnalyticsEvent): void;
  /** Sets properties on the organization group (plan, status, kind). */
  identifyOrganization(organizationId: string, properties: AnalyticsProperties): void;
  /** Flushes queued events; call during graceful shutdown. */
  shutdown(timeoutMs?: number): Promise<void>;
}

export interface PostHogConfig {
  /** Absent or empty: analytics are off and the no-op implementation is returned. */
  readonly key?: string | undefined;
  readonly host: string;
}

const ORGANIZATION_GROUP = 'organization';

export const noopAnalytics: Analytics = {
  enabled: false,
  capture: () => undefined,
  identifyOrganization: () => undefined,
  shutdown: () => Promise.resolve(),
};

export function createPostHog(config: PostHogConfig): Analytics {
  const key = config.key?.trim() ?? '';
  if (key === '') {
    return noopAnalytics;
  }
  // No GeoIP: server-side events would be located at the data centre, not the user.
  const client = new PostHog(key, { host: config.host, disableGeoip: true });
  return {
    enabled: true,
    capture(event) {
      client.capture({
        distinctId: event.distinctId,
        event: event.event,
        ...(event.properties === undefined ? {} : { properties: { ...event.properties } }),
        ...(event.organizationId === undefined
          ? {}
          : { groups: { [ORGANIZATION_GROUP]: event.organizationId } }),
      });
    },
    identifyOrganization(organizationId, properties) {
      client.groupIdentify({
        groupType: ORGANIZATION_GROUP,
        groupKey: organizationId,
        properties: { ...properties },
      });
    },
    shutdown: (timeoutMs) => client.shutdown(timeoutMs),
  };
}
